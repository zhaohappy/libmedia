import { readFile } from 'node:fs/promises'
import { expect, test, vi } from 'vitest'
import { createAVIFormatContext, demux } from '@libmedia/avformat'
import IMatroskaFormat from '@libmedia/avformat/IMatroskaFormat'
import { AVMediaType, IOFlags } from '@libmedia/avutil'
import { IOReader } from '@libmedia/common/io'

const segmentStart = 52
const seekHead = 0x114d9b74
const cues = 0x1c53bb6b
const cluster = 0x1f43b675

function entry(id: number, offset: number) {
  const bytes = Buffer.from('4dbb8e53ab840000000053ac8400000000', 'hex')
  bytes.writeUInt32BE(id, 6)
  bytes.writeUInt32BE(offset - segmentStart, 13)
  return bytes
}

function head(...entries: Buffer[]) {
  const data = Buffer.concat(entries)
  return Buffer.concat([Buffer.from('114d9b74', 'hex'), Buffer.from([0x80 + data.length]), data])
}

for (const network of [false, true]) {
  test(`seek through a trailing Matroska SeekHead (network=${network})`, async () => {
    const sample = await readFile(new URL('../../samples/h264_aac.mkv', import.meta.url))
    // Preserve all existing cluster offsets and move the Cues reference to EOF.
    const cuesOffset = sample.lastIndexOf(Buffer.from('1c53bb6b', 'hex'))
    const firstCluster = sample.indexOf(Buffer.from('1f43b675', 'hex'))
    const first = head(entry(seekHead, sample.length))
    const last = head(entry(seekHead, segmentStart), entry(cluster, firstCluster), entry(cues, cuesOffset))
    const file = Buffer.concat([sample, last])
    file.writeBigUInt64BE((1n << 56n) | BigInt(file.length - segmentStart), segmentStart - 8)
    first.copy(file, segmentStart)
    // Replace the rest of the original 70-byte SeekHead with a Void.
    file.fill(0, segmentStart + first.length, segmentStart + 70)
    file.set([0xec, 0x80 + 70 - first.length - 2], segmentStart + first.length)

    const context = createAVIFormatContext()
    const reader = new IOReader(file.length)
    reader.appendBuffer(file)
    reader.flags = IOFlags.SEEKABLE | (network ? IOFlags.NETWORK : 0)
    const seek = vi.spyOn(reader, 'seek')
    const format = new IMatroskaFormat()
    context.ioReader = reader
    context.iformat = format
    try {
      await demux.open(context)
      expect(reader.getPos()).toBe(BigInt(firstCluster))
      expect(seek.mock.calls.filter(([pos]) => pos === BigInt(sample.length))).toHaveLength(1)
      expect(seek.mock.calls.some(([pos]) => pos === BigInt(cuesOffset))).toBe(!network)
      const video = context.getStreamByMediaType(AVMediaType.AVMEDIA_TYPE_VIDEO)
      for (const timestamp of [4200n, 4500n]) {
        await format.seek(context, video, timestamp, 0)
        // The sample's 4021 ms video cue points at the last cluster.
        expect(reader.getPos()).toBe(BigInt(file.lastIndexOf(Buffer.from('1f43b675', 'hex'), cuesOffset)))
      }
      expect(seek.mock.calls.filter(([pos]) => pos === BigInt(cuesOffset))).toHaveLength(1)
    }
    finally {
      context.destroy()
    }
  })
}
