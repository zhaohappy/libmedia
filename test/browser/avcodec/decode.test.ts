import { expect, test } from 'vitest'

import { demux, createAVIFormatContext } from '@libmedia/avformat'
import IIsobmffFormat from '@libmedia/avformat/IIsobmffFormat'
import { AVMediaType, createAVPacket, destroyAVPacket } from '@libmedia/avutil'
import getFileReader from '../util/getFileReader'
import { WebAudioDecoder, WebVideoDecoder } from '@libmedia/avcodec'

import h264AacMp4 from '../../samples/h264_aac.mp4?url'
import { support } from '@libmedia/common'

test('webcodec h264 decode', async () => {

  if (!support.videoDecoder) {
    return
  }

  const iformatContext = createAVIFormatContext()

  const { ioReader, closeIOReader } = await getFileReader(h264AacMp4)

  const iformat = new IIsobmffFormat()

  iformatContext.ioReader = ioReader
  iformatContext.iformat = iformat

  const avpacket = createAVPacket()

  await demux.open(iformatContext)
  await demux.analyzeStreams(iformatContext)

  let stop = false

  const videoStream = iformatContext.getStreamByMediaType(AVMediaType.AVMEDIA_TYPE_VIDEO)

  if (!(await WebVideoDecoder.isSupported(addressof(videoStream.codecpar), true))
    && !(await WebVideoDecoder.isSupported(addressof(videoStream.codecpar), false))
  ) {
    iformatContext.destroy()
    destroyAVPacket(avpacket)
    closeIOReader()
    return
  }

  const decoder = new WebVideoDecoder({
    enableHardwareAcceleration: await WebVideoDecoder.isSupported(addressof(videoStream.codecpar), true),
    onReceiveVideoFrame(frame, alpha) {
      expect(frame.codedWidth).toBe(640)
      expect(frame.codedHeight).toBe(360)
      stop = true
      frame.close()
    },
    onError(error) {

    }
  })

  let ret = await decoder.open(addressof(videoStream.codecpar))

  expect(ret).toBe(0)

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

  if (!support.audioDecoder) {
    return
  }

  const iformatContext = createAVIFormatContext()

  const { ioReader, closeIOReader } = await getFileReader(h264AacMp4)

  const iformat = new IIsobmffFormat()

  iformatContext.ioReader = ioReader
  iformatContext.iformat = iformat

  const avpacket = createAVPacket()

  await demux.open(iformatContext)
  await demux.analyzeStreams(iformatContext)

  let stop = false

  const audioStream = iformatContext.getStreamByMediaType(AVMediaType.AVMEDIA_TYPE_AUDIO)

  if (!(await WebAudioDecoder.isSupported(addressof(audioStream.codecpar)))) {
    return
  }

  const decoder = new WebAudioDecoder({
    onReceiveAudioData(frame) {
      expect(frame.sampleRate).toBe(48000)
      expect(frame.numberOfChannels).toBe(1)
      stop = true
    },
    onError(error) {

    }
  })

  let ret = await decoder.open(addressof(audioStream.codecpar))

  expect(ret).toBe(0)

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
