/*
 * libmedia ac3 util
 *
 * 版权所有 (C) 2024 赵高兴
 * Copyright (C) 2024 Gaoxing Zhao
 *
 * 此文件是 libmedia 的一部分
 * This file is part of libmedia.
 * 
 * libmedia 是自由软件；您可以根据 GNU Lesser General Public License（GNU LGPL）3.1
 * 或任何其更新的版本条款重新分发或修改它
 * libmedia is free software; you can redistribute it and/or
 * modify it under the terms of the GNU Lesser General Public
 * License as published by the Free Software Foundation; either
 * version 3.1 of the License, or (at your option) any later version.
 * 
 * libmedia 希望能够为您提供帮助，但不提供任何明示或暗示的担保，包括但不限于适销性或特定用途的保证
 * 您应自行承担使用 libmedia 的风险，并且需要遵守 GNU Lesser General Public License 中的条款和条件。
 * libmedia is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU
 * Lesser General Public License for more details.
 *
 */

import { AVChannelLayout, AVChannel } from '../audiosamplefmt'

import {
  BitReader,
  type Uint8ArrayInterface
} from '@libmedia/common/io'

const MlpQuants: int32[] = [
  16, 20, 24, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0
]

const MlpChannels: int32[] = [
  1, 2, 3, 4, 3, 4, 5, 3, 4, 5, 4, 5, 6, 4, 5, 4,
  5, 6, 5, 5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
]

const MlpLayout: AVChannelLayout[] = [
  AVChannelLayout.AV_CHANNEL_LAYOUT_MONO,
  AVChannelLayout.AV_CHANNEL_LAYOUT_STEREO,
  AVChannelLayout.AV_CHANNEL_LAYOUT_2_1,
  AVChannelLayout.AV_CHANNEL_LAYOUT_QUAD,
  AVChannelLayout.AV_CHANNEL_LAYOUT_STEREO | AVChannel.AV_CHANNEL_LOW_FREQUENCY,
  AVChannelLayout.AV_CHANNEL_LAYOUT_2_1 | AVChannel.AV_CHANNEL_LOW_FREQUENCY,
  AVChannelLayout.AV_CHANNEL_LAYOUT_QUAD | AVChannel.AV_CHANNEL_LOW_FREQUENCY,
  AVChannelLayout.AV_CHANNEL_LAYOUT_SURROUND,
  AVChannelLayout.AV_CHANNEL_LAYOUT_4POINT0,
  AVChannelLayout.AV_CHANNEL_LAYOUT_5POINT0_BACK,
  AVChannelLayout.AV_CHANNEL_LAYOUT_SURROUND | AVChannel.AV_CHANNEL_LOW_FREQUENCY,
  AVChannelLayout.AV_CHANNEL_LAYOUT_4POINT0 | AVChannel.AV_CHANNEL_LOW_FREQUENCY,
  AVChannelLayout.AV_CHANNEL_LAYOUT_5POINT1_BACK,
  AVChannelLayout.AV_CHANNEL_LAYOUT_4POINT0,
  AVChannelLayout.AV_CHANNEL_LAYOUT_5POINT0_BACK,
  AVChannelLayout.AV_CHANNEL_LAYOUT_SURROUND | AVChannel.AV_CHANNEL_LOW_FREQUENCY,
  AVChannelLayout.AV_CHANNEL_LAYOUT_4POINT0 | AVChannel.AV_CHANNEL_LOW_FREQUENCY,
  AVChannelLayout.AV_CHANNEL_LAYOUT_5POINT1_BACK,
  AVChannelLayout.AV_CHANNEL_LAYOUT_QUAD | AVChannel.AV_CHANNEL_LOW_FREQUENCY,
  AVChannelLayout.AV_CHANNEL_LAYOUT_5POINT0_BACK,
  AVChannelLayout.AV_CHANNEL_LAYOUT_5POINT1_BACK,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
]

const ThdChanCount: int32[] = [
  //  LR    C   LFE  LRs LRvh  LRc LRrs  Cs   Ts  LRsd  LRw  Cvh  LFE2
  2, 1, 1, 2, 2, 2, 2, 1, 1, 2, 2, 1, 1
]

const ThdLayout: int32[] = [
  // LR
  AVChannel.AV_CHANNEL_FRONT_LEFT | AVChannel.AV_CHANNEL_FRONT_RIGHT,
  // C
  AVChannel.AV_CHANNEL_FRONT_CENTER,
  // LFE
  AVChannel.AV_CHANNEL_LOW_FREQUENCY,
  // LRs
  AVChannel.AV_CHANNEL_SIDE_LEFT | AVChannel.AV_CHANNEL_SIDE_RIGHT,
  // LRvh
  AVChannel.AV_CHANNEL_TOP_FRONT_LEFT | AVChannel.AV_CHANNEL_TOP_FRONT_RIGHT,
  // LRc
  AVChannel.AV_CHANNEL_FRONT_LEFT_OF_CENTER | AVChannel.AV_CHANNEL_FRONT_RIGHT_OF_CENTER,
  // LRrs
  AVChannel.AV_CHANNEL_BACK_LEFT | AVChannel.AV_CHANNEL_BACK_RIGHT,
  // Cs
  AVChannel.AV_CHANNEL_BACK_CENTER,
  // Ts
  AVChannel.AV_CHANNEL_TOP_CENTER,
  // LRsd
  AVChannel.AV_CHANNEL_SURROUND_DIRECT_LEFT | AVChannel.AV_CHANNEL_SURROUND_DIRECT_RIGHT,
  // LRw
  AVChannel.AV_CHANNEL_WIDE_LEFT | AVChannel.AV_CHANNEL_WIDE_RIGHT,
  // Cvh
  AVChannel.AV_CHANNEL_TOP_FRONT_CENTER,
  // LFE2
  AVChannel.AV_CHANNEL_LOW_FREQUENCY_2
]

function mlpSampleRate(sampleRate: int32) {
  if (sampleRate == 0xF) {
    return 0
  }

  return (sampleRate & 8 ? 44100 : 48000) << (sampleRate & 7)
}

function trueHDChannels(map: int32) {
  let channels = 0

  for (let i = 0; i < 13; i++) {
    channels += ThdChanCount[i] * ((map >> i) & 1)
  }

  return channels
}

function TrueHDLayout(map: int32) {
  let layout = 0
  for (let i = 0; i < 13; i++) {
    layout |= ThdLayout[i] * ((map >> i) & 1)
  }
  return layout
}

export interface MlpHeaderInfo {
  syncWord: uint16
  streamType: 0xbb | 0xba
  group1Bits: int32
  group2Bits: int32
  group1SampleRate: int32
  group2SampleRate: int32
  channelArrangement: int32
  channelsMlp: int32
  channelLayoutMlp: int32
  channelModifierThdStream0: int32
  channelModifierThdStream1: int32
  channelModifierThdStream2: int32
  channelsThdStream1: int32
  channelsThdStream2: int32
  channelLayoutThdStream1: int32
  channelLayoutThdStream2: int32
  accessUnitSize: int32
  accessUnitSizePow2: int32
  isVbr: int32
  peakBitrate: int32
  numSubStreams: int32
  extendedSubstreamInfo: int32
  substreamInfo: int32
  sampleRate: int32
  channels: int32
}

export function parseHeader(buf: Uint8ArrayInterface) {
  const bitReader = new BitReader(buf.length)
  bitReader.appendBuffer(buf)

  if (buf.length < 4) {
    return -1
  }

  let syncWord = bitReader.readU(32) >>> 0

  if (syncWord !== 0xF8726FBA && syncWord !== 0xF8726FBB) {
    if (buf.length < 8) {
      return -1
    }
    syncWord = bitReader.readU(32) >>> 0
    if (syncWord !== 0xF8726FBA && syncWord !== 0xF8726FBB) {
      return -1
    }
  }

  const info: MlpHeaderInfo = {
    syncWord,
    streamType: (syncWord & 0xff) as 0xbb,
    group1Bits: -1,
    group2Bits: -1,
    group1SampleRate: -1,
    group2SampleRate: -1,
    channelArrangement: -1,
    channelsMlp: -1,
    channelLayoutMlp: -1,
    channelModifierThdStream0: -1,
    channelModifierThdStream1: -1,
    channelModifierThdStream2: -1,
    channelsThdStream1: -1,
    channelsThdStream2: -1,
    channelLayoutThdStream1: -1,
    channelLayoutThdStream2: -1,
    accessUnitSize: -1,
    accessUnitSizePow2: -1,
    isVbr: -1,
    peakBitrate: -1,
    numSubStreams: -1,
    extendedSubstreamInfo: -1,
    substreamInfo: -1,
    sampleRate: -1,
    channels: -1
  }

  let rateBits: int32
  let channelArrangement: int32

  if (info.streamType === 0xbb) {
    info.group1Bits = MlpQuants[bitReader.readU(4)]
    info.group2Bits = MlpQuants[bitReader.readU(4)]
    rateBits = bitReader.readU(4)
    info.group1SampleRate = mlpSampleRate(rateBits)
    info.group2SampleRate = mlpSampleRate(bitReader.readU(4))

    bitReader.skip(11)

    info.channelArrangement = channelArrangement = bitReader.readU(5)
    info.channelsMlp = MlpChannels[channelArrangement]
    info.channelLayoutMlp = MlpLayout[channelArrangement]

    info.sampleRate = info.group1SampleRate
    info.channels = info.channelsMlp
  }
  else if (info.streamType === 0xba) {
    info.group1Bits = 24
    info.group2Bits = 0
    rateBits = bitReader.readU(4)
    info.group1SampleRate = mlpSampleRate(rateBits)
    info.group2SampleRate = 0

    bitReader.skip(4)

    info.channelModifierThdStream0 = bitReader.readU(2)
    info.channelModifierThdStream1 = bitReader.readU(2)

    info.channelArrangement = channelArrangement = bitReader.readU(5)
    info.channelsThdStream1 = trueHDChannels(channelArrangement)
    info.channelLayoutThdStream1 = TrueHDLayout[channelArrangement]

    info.channelModifierThdStream2 = bitReader.readU(2)
    channelArrangement = bitReader.readU(13)
    info.channelsThdStream2 = trueHDChannels(channelArrangement)
    info.channelLayoutThdStream2 = TrueHDLayout[channelArrangement]

    info.sampleRate = info.group1SampleRate
    info.channels = info.channelsThdStream1
  }
  else {
    return -2
  }

  info.accessUnitSize = 40 << (rateBits & 7)
  info.accessUnitSizePow2 = 64 << (rateBits & 7)

  bitReader.skip(48)

  info.isVbr = bitReader.readU1()

  info.peakBitrate = (bitReader.readU(15) * info.group1Bits + 8) >> 4

  info.numSubStreams = bitReader.readU(4)

  bitReader.skip(2)
  info.extendedSubstreamInfo = bitReader.readU( 2)
  info.substreamInfo = bitReader.readU(8)

  return info
}
