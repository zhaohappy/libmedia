/*
 * libmedia isHdr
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

import { getAVPixelFormatDescriptor } from '../pixelFormatDescriptor'
import { AVMediaType, AVPacketSideDataType } from '../codec'
import type AVCodecParameters from '../struct/avcodecparameters'
import type { AVPixelFormat } from '../pixfmt'
import { AVColorTransferCharacteristic } from '../pixfmt'
import { getSideData } from '../util/avpacket'
import { mapColorTrc } from './videoFrame2AVFrame'

const HDRPrimaries = ['bt2020', 'bt2100', 'st2048', 'p3-dcl', 'hlg']

export function isHdr(parameters: pointer<AVCodecParameters>) {
  if (parameters.codecType !== AVMediaType.AVMEDIA_TYPE_VIDEO) {
    return false
  }

  const descriptor = getAVPixelFormatDescriptor(parameters.format as AVPixelFormat)
  if (!descriptor || descriptor.comp[0].depth <= 8) {
    return false
  }

  return parameters.colorTrc === AVColorTransferCharacteristic.AVCOL_TRC_ARIB_STD_B67
    || parameters.colorTrc === AVColorTransferCharacteristic.AVCOL_TRC_SMPTE2084
}

export function isHdrVideoFrame(videoFrame: VideoFrame) {
  const colorSpace = videoFrame.realColorSpace || videoFrame.colorSpace
  const transfer = mapColorTrc(colorSpace.transfer)
  // @ts-ignore
  return transfer === AVColorTransferCharacteristic.AVCOL_TRC_SMPTE2084
    || transfer === AVColorTransferCharacteristic.AVCOL_TRC_ARIB_STD_B67
    || HDRPrimaries.some((p) => p === colorSpace.primaries)
}

export function isDolbyVision(parameters: pointer<AVCodecParameters>) {
  const sideData = getSideData(
    addressof(parameters.codedSideData),
    addressof(parameters.nbCodedSideData),
    AVPacketSideDataType.AV_PKT_DATA_DOVI_CONF
  )
  return sideData !== nullptr
}
