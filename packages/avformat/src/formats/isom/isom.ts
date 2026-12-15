/*
 * libmedia isom defined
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

import { AVCodecID } from '@libmedia/avutil'

export const Mp4Object2AVCodecID = {
  0x08: AVCodecID.AV_CODEC_ID_MOV_TEXT,
  0x20: AVCodecID.AV_CODEC_ID_MPEG4,
  0x21: AVCodecID.AV_CODEC_ID_H264,
  0x23: AVCodecID.AV_CODEC_ID_HEVC,
  0x33: AVCodecID.AV_CODEC_ID_VVC,
  0xB1: AVCodecID.AV_CODEC_ID_VP9,

  0x60: AVCodecID.AV_CODEC_ID_MPEG2VIDEO,
  0x61: AVCodecID.AV_CODEC_ID_MPEG2VIDEO,
  0x62: AVCodecID.AV_CODEC_ID_MPEG2VIDEO,
  0x63: AVCodecID.AV_CODEC_ID_MPEG2VIDEO,
  0x64: AVCodecID.AV_CODEC_ID_MPEG2VIDEO,
  0x65: AVCodecID.AV_CODEC_ID_MPEG2VIDEO,

  0x40: AVCodecID.AV_CODEC_ID_AAC,
  0x66: AVCodecID.AV_CODEC_ID_AAC,
  0x67: AVCodecID.AV_CODEC_ID_AAC,
  0x68: AVCodecID.AV_CODEC_ID_AAC,
  0x69: AVCodecID.AV_CODEC_ID_MP3,
  0x6B: AVCodecID.AV_CODEC_ID_MP3,
  0xAD: AVCodecID.AV_CODEC_ID_OPUS,
  0xC1: AVCodecID.AV_CODEC_ID_FLAC,
  0xDD: AVCodecID.AV_CODEC_ID_VORBIS,
  0x6C: AVCodecID.AV_CODEC_ID_MJPEG,
  0x6D: AVCodecID.AV_CODEC_ID_PNG,
  0xA5: AVCodecID.AV_CODEC_ID_AC3,
  0xA6: AVCodecID.AV_CODEC_ID_EAC3,
  0xA9: AVCodecID.AV_CODEC_ID_DTS,

  0xA3: AVCodecID.AV_CODEC_ID_VC1,

  0: AVCodecID.AV_CODEC_ID_NONE
}
