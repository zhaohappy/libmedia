import { expect, test } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs/promises'

import { demux, createAVIFormatContext } from '@libmedia/avformat'
import IIsobmffFormat from '@libmedia/avformat/IIsobmffFormat'
import { AVMediaType, compileResource, createAVPacket, destroyAVFrame, destroyAVPacket } from '@libmedia/avutil'
import getFileReader from '../util/getFileReader'
import { WasmAudioDecoder, WasmVideoDecoder } from '@libmedia/avcodec'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

test('wasm h264 decode', async () => {

  const iformatContext = createAVIFormatContext()

  const { ioReader, closeIOReader } = await getFileReader(path.join(__dirname, '../../', 'samples/h264_aac.mp4'))

  const iformat = new IIsobmffFormat()

  iformatContext.ioReader = ioReader
  iformatContext.iformat = iformat

  const avpacket = createAVPacket()

  await demux.open(iformatContext)
  await demux.analyzeStreams(iformatContext)

  let ret = await demux.readAVPacket(iformatContext, avpacket)

  expect(ret).toBe(0)

  let stop = false

  const videoStream = iformatContext.getStreamByMediaType(AVMediaType.AVMEDIA_TYPE_VIDEO)
  const decoder = new WasmVideoDecoder({
    resource: await compileResource(
      new Uint8Array(await fs.readFile(path.join(__dirname, '../../../', 'dist/decode/h264-simd.wasm'))).buffer,
      true
    ),
    onReceiveAVFrame(frame) {
      expect(frame.width).toBe(640)
      expect(frame.height).toBe(360)
      stop = true
      destroyAVFrame(frame)
    }
  })

  await decoder.open(addressof(videoStream.codecpar))

  while (1) {

    let ret = await demux.readAVPacket(iformatContext, avpacket)
    if (ret !== 0) {
      break
    }
    if (avpacket.streamIndex === videoStream.index) {
      ret = decoder.decode(avpacket)
      expect(ret).toBe(0)
    }

    if (stop) {
      break
    }
  }
  await decoder.flush()
  decoder.close()
  iformatContext.destroy()
  destroyAVPacket(avpacket)
  closeIOReader()
})

test('wasm aac decode', async () => {

  const iformatContext = createAVIFormatContext()

  const { ioReader, closeIOReader } = await getFileReader(path.join(__dirname, '../../', 'samples/h264_aac.mp4'))

  const iformat = new IIsobmffFormat()

  iformatContext.ioReader = ioReader
  iformatContext.iformat = iformat

  const avpacket = createAVPacket()

  await demux.open(iformatContext)
  await demux.analyzeStreams(iformatContext)

  let ret = await demux.readAVPacket(iformatContext, avpacket)

  expect(ret).toBe(0)

  let stop = false

  const audioStream = iformatContext.getStreamByMediaType(AVMediaType.AVMEDIA_TYPE_AUDIO)
  const decoder = new WasmAudioDecoder({
    resource: await compileResource(
      new Uint8Array(await fs.readFile(path.join(__dirname, '../../../', 'dist/decode/aac-simd.wasm'))).buffer,
      true
    ),
    onReceiveAVFrame(frame) {
      expect(frame.sampleRate).toBe(48000)
      expect(frame.chLayout.nbChannels).toBe(1)
      stop = true
      destroyAVFrame(frame)
    }
  })

  await decoder.open(addressof(audioStream.codecpar))

  while (1) {

    let ret = await demux.readAVPacket(iformatContext, avpacket)
    if (ret !== 0) {
      break
    }
    if (avpacket.streamIndex === audioStream.index) {
      ret = decoder.decode(avpacket)
      expect(ret).toBe(0)
    }

    if (stop) {
      break
    }
  }
  await decoder.flush()
  decoder.close()
  iformatContext.destroy()
  destroyAVPacket(avpacket)
  closeIOReader()
})
