import { describe, expect, test } from 'vitest'

import { demux, createAVIFormatContext } from '@libmedia/avformat'
import IIsobmffFormat from '@libmedia/avformat/IIsobmffFormat'
import { AVCodecID, AVMediaType, createAVPacket, destroyAVPacket } from '@libmedia/avutil'
import getFileReader from '../util/getFileReader'

import h264AacMp4 from '../../samples/h264_aac.mp4?url'

describe('demux', () => {
  test('demux mp4', async () => {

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
    expect(iformatContext.streams.length).toBe(2)

    const audioStream = iformatContext.getStreamByMediaType(AVMediaType.AVMEDIA_TYPE_AUDIO)
    const videoStream = iformatContext.getStreamByMediaType(AVMediaType.AVMEDIA_TYPE_VIDEO)

    expect(audioStream.codecpar.codecId).toBe(AVCodecID.AV_CODEC_ID_AAC)
    expect(audioStream.codecpar.sampleRate).toBe(48000)
    expect(audioStream.codecpar.chLayout.nbChannels).toBe(1)
    expect(audioStream.codecpar.profile).toBe(2)

    expect(videoStream.codecpar.codecId).toBe(AVCodecID.AV_CODEC_ID_H264)
    expect(videoStream.codecpar.width).toBe(640)
    expect(videoStream.codecpar.height).toBe(360)
    expect(videoStream.codecpar.profile).toBe(100)
    expect(videoStream.codecpar.level).toBe(30)

    iformatContext.destroy()
    destroyAVPacket(avpacket)
    closeIOReader()
  })
})
