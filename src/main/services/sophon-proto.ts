import protobuf from 'protobufjs'
import { decompress } from 'fzstd'

export interface SophonAssetChunk {
  chunkName: string
  chunkDecompressedHashMd5: string
  chunkOnFileOffset: number
  chunkSize: number
  chunkSizeDecompressed: number
}

export interface SophonAssetProperty {
  assetName: string
  assetChunks: SophonAssetChunk[]
  assetType: number
  assetSize: number
  assetHashMd5: string
}

export interface SophonManifest {
  assets: SophonAssetProperty[]
}

const SOPHON_PROTO_JSON = {
  nested: {
    SophonManifestProto: {
      fields: {
        assets: {
          rule: 'repeated',
          type: 'AssetProperty',
          id: 1
        }
      }
    },
    AssetProperty: {
      fields: {
        assetName: { type: 'string', id: 1 },
        assetChunks: { rule: 'repeated', type: 'AssetChunk', id: 2 },
        assetType: { type: 'int32', id: 3 },
        assetSize: { type: 'int64', id: 4 },
        assetHashMd5: { type: 'string', id: 5 }
      }
    },
    AssetChunk: {
      fields: {
        chunkName: { type: 'string', id: 1 },
        chunkDecompressedHashMd5: { type: 'string', id: 2 },
        chunkOnFileOffset: { type: 'int64', id: 3 },
        chunkSize: { type: 'int64', id: 4 },
        chunkSizeDecompressed: { type: 'int64', id: 5 }
      }
    }
  }
}

const root = protobuf.Root.fromJSON(SOPHON_PROTO_JSON)
const SophonManifestType = root.lookupType('SophonManifestProto')

export function isZstdBuffer(buf: Uint8Array): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x28 &&
    buf[1] === 0xb5 &&
    buf[2] === 0x2f &&
    buf[3] === 0xfd
  )
}

export function decodeSophonManifest(rawData: Uint8Array): SophonManifest {
  const payload = isZstdBuffer(rawData) ? decompress(rawData) : rawData
  const decoded = SophonManifestType.decode(payload)
  const obj = SophonManifestType.toObject(decoded, {
    longs: Number,
    defaults: true,
    arrays: true
  }) as {
    assets?: Array<{
      assetName: string
      assetChunks: Array<{
        chunkName: string
        chunkDecompressedHashMd5: string
        chunkOnFileOffset: number
        chunkSize: number
        chunkSizeDecompressed: number
      }>
      assetType: number
      assetSize: number
      assetHashMd5: string
    }>
  }

  return {
    assets: (obj.assets ?? []).map((a) => ({
      assetName: a.assetName,
      assetType: a.assetType,
      assetSize: Number(a.assetSize) || 0,
      assetHashMd5: a.assetHashMd5,
      assetChunks: (a.assetChunks ?? []).map((c) => ({
        chunkName: c.chunkName,
        chunkDecompressedHashMd5: c.chunkDecompressedHashMd5,
        chunkOnFileOffset: Number(c.chunkOnFileOffset) || 0,
        chunkSize: Number(c.chunkSize) || 0,
        chunkSizeDecompressed: Number(c.chunkSizeDecompressed) || 0
      }))
    }))
  }
}

export function encodeSophonManifest(manifest: SophonManifest): Uint8Array {
  const msg = SophonManifestType.create(manifest)
  return SophonManifestType.encode(msg).finish()
}
