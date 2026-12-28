import { expect, test } from 'vitest'

import { demux, createAVIFormatContext } from '@libmedia/avformat'
import IIsobmffFormat from '@libmedia/avformat/IIsobmffFormat'
import { AVMediaType, createAVPacket, destroyAVPacket } from '@libmedia/avutil'
import getFileReader from '../util/getFileReader'
import { WebAudioDecoder, WebVideoDecoder } from '@libmedia/avcodec'

import h264AacMp4 from '../../samples/h264_aac.mp4?url'

test('webcodec h264 decode', async () => {

  const iformatContext = createAVIFormatContext()

  const { ioReader, closeIOReader } = await getFileReader(h264AacMp4)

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
  const decoder = new WebVideoDecoder({
    onReceiveVideoFrame(frame, alpha) {
      expect(frame.codedWidth).toBe(640)
      expect(frame.codedHeight).toBe(360)
      stop = true
      frame.close()
    },
    onError(error) {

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

test('webcodec aac decode', async () => {

  const iformatContext = createAVIFormatContext()

  const { ioReader, closeIOReader } = await getFileReader(h264AacMp4)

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
  const decoder = new WebAudioDecoder({
    onReceiveAudioData(frame) {
      expect(frame.sampleRate).toBe(48000)
      expect(frame.numberOfChannels).toBe(1)
      stop = true
    },
    onError(error) {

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
