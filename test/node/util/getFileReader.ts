import { IOFlags } from '@libmedia/avutil'
import { IOError, IOReader } from '@libmedia/common/io'
import fs from 'node:fs/promises'

export default async function getFileReader(filePath: string) {
  const ioReader = new IOReader()

  let filePos = 0n
  const stat = await fs.stat(filePath)
  const file = await fs.open(filePath, 'r')

  ioReader.onFlush = async (buffer) => {
    if (filePos >= stat.size) {
      return IOError.END
    }
    const { bytesRead } = await file.read(
      buffer,
      0,
      Math.min(buffer.length, stat.size - static_cast<double>(filePos)),
      static_cast<double>(filePos)
    )
    filePos += static_cast<int64>(bytesRead as uint32)
    return bytesRead
  }
  ioReader.onSeek = (pos) => {
    filePos = pos
    return 0
  }

  ioReader.onSize = async () => {
    return static_cast<int64>(stat.size)
  }
  ioReader.flags |= IOFlags.SEEKABLE

  return {
    ioReader,
    closeIOReader: () => {
      file.close()
    }
  }
}
