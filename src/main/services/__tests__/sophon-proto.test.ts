import { describe, expect, it } from 'vitest'
import { decodeSophonManifest, encodeSophonManifest, isZstdBuffer } from '../sophon-proto'
import { computeBufferMd5 } from '../sophon-engine'

describe('sophon-proto', () => {
  it('encodes and decodes SophonManifestProto roundtrip', () => {
    const chunkPayload = new Uint8Array([1, 2, 3, 4, 5])
    const chunkMd5 = computeBufferMd5(chunkPayload)

    const encoded = encodeSophonManifest({
      assets: [
        {
          assetName: 'GenshinImpact_Data/globalgamemanagers',
          assetType: 0,
          assetSize: 5,
          assetHashMd5: chunkMd5,
          assetChunks: [
            {
              chunkName: 'abc123_0',
              chunkDecompressedHashMd5: chunkMd5,
              chunkOnFileOffset: 0,
              chunkSize: 5,
              chunkSizeDecompressed: 5
            }
          ]
        }
      ]
    })

    const decoded = decodeSophonManifest(encoded)
    expect(decoded.assets).toHaveLength(1)
    expect(decoded.assets[0].assetName).toBe('GenshinImpact_Data/globalgamemanagers')
    expect(decoded.assets[0].assetChunks[0].chunkName).toBe('abc123_0')
    expect(decoded.assets[0].assetChunks[0].chunkDecompressedHashMd5).toBe(chunkMd5)
  })

  it('detects Zstandard magic header bytes', () => {
    expect(isZstdBuffer(new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 0x00]))).toBe(true)
    expect(isZstdBuffer(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe(false)
  })
})
