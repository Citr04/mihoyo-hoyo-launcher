const ENDPOINTS = [
  {
    region: 'cn',
    name: '米哈游国服 (CN)',
    base: 'https://hyp-api.mihoyo.com/hyp/hyp-connect/api',
    launcherId: 'jGHBHlcOq1'
  },
  {
    region: 'os',
    name: 'HoYoPlay 国际服 (OS)',
    base: 'https://sg-hyp-api.hoyoverse.com/hyp/hyp-connect/api',
    launcherId: 'VYTpXlbWo8'
  }
]

async function main() {
  for (const ep of ENDPOINTS) {
    const gamesUrl = `${ep.base}/getGames?launcher_id=${ep.launcherId}&language=zh-cn`
    const branchesUrl = `${ep.base}/getGameBranches?launcher_id=${ep.launcherId}`
    const [gamesRes, branchesRes] = await Promise.all([fetch(gamesUrl), fetch(branchesUrl)])
    if (!gamesRes.ok || !branchesRes.ok) {
      throw new Error(`${ep.region} HTTP error: ${gamesRes.status}/${branchesRes.status}`)
    }
    const gamesJson = await gamesRes.json()
    const branchesJson = await branchesRes.json()
    const games = gamesJson.data?.games ?? []
    const branches = branchesJson.data?.game_branches ?? []
    console.log(`\n[${ep.name}] retcode=${gamesJson.retcode}, games=${games.length}, branches=${branches.length}`)
    for (const g of games) {
      const b = branches.find((x) => x.game?.id === g.id)
      console.log(`  - ${g.display?.name ?? g.biz} (${g.biz}) | id=${g.id} | version=${b?.main?.tag ?? 'N/A'}`)
    }
  }
}

main().catch((err) => {
  console.error('Smoke test failed:', err)
  process.exit(1)
})
