// SPDX-License-Identifier: GPL-3.0-only

export const formatAddress = (value) => '0x' + value.toString(16).toUpperCase().padStart(8, '0')

export function formatSize(bytes) {
  for (const [unit, scale] of [['GiB', 2 ** 30], ['MiB', 2 ** 20], ['KiB', 2 ** 10]]) {
    if (bytes >= scale) {
      const value = bytes / scale
      return `${Number.isInteger(value) ? value : value.toFixed(1)} ${unit}`
    }
  }
  return `${bytes} B`
}
