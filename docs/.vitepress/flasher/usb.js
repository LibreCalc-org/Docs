// SPDX-License-Identifier: GPL-3.0-only
// LibreCalc's USB requests over WebUSB. A request is the protocol's magic, a command byte, the
// name's length (one byte), the data's length (four bytes, little-endian), the name and the data;
// the reply is the magic, a status byte, the payload's length and the payload.
export const VENDOR_ID = 0x0483
export const PRODUCT_ID = 0xa291
const ENDPOINT = 1
const PACKET = 64
const VENDOR_CLASS = 0xff
const TIMEOUT = 20_000

export class TimeoutError extends Error {}

export function frame(magic, command, name = '', data = new Uint8Array(0)) {
  const encoder = new TextEncoder()
  const nameBytes = encoder.encode(name)
  const out = new Uint8Array(10 + nameBytes.length + data.length)
  out.set(encoder.encode(magic + command))
  out[5] = nameBytes.length
  new DataView(out.buffer).setUint32(6, data.length, true)
  out.set(nameBytes, 10)
  out.set(data, 10 + nameBytes.length)
  return out
}

// `transport` has `write(bytes)` and `read(length, timeout)`, which returns at most `length` bytes,
// and keeps in `pending` what was read past the end of a reply. `size` is the length an OK reply
// to this command always has, if it has a fixed one.
export async function exchange(transport, protocol, command, { name = '', data, timeout = TIMEOUT, size } = {}) {
  const take = async (count) => {
    transport.pending ??= new Uint8Array(0)
    while (transport.pending.length < count) {
      const part = await transport.read(Math.ceil((count - transport.pending.length) / PACKET) * PACKET, timeout)
      transport.pending = concat([transport.pending, part])
    }
    const out = transport.pending.slice(0, count)
    transport.pending = transport.pending.subarray(count)
    return out
  }
  await transport.write(frame(protocol.magic, command, name, data))
  for (;;) {
    const header = await take(9)
    if (new TextDecoder().decode(header.subarray(0, 4)) !== protocol.magic) {
      transport.pending = new Uint8Array(0)
      throw new Error(`the calculator's reply is not ${protocol.magic}`)
    }
    const status = header[4]
    const payload = await take(new DataView(header.buffer).getUint32(5, true))
    if (status !== 0) {
      const detail = new TextDecoder().decode(payload)
      const message = protocol.statuses[status] ?? `error ${status}`
      throw new Error(detail ? `${message} (${detail})` : message)
    }
    // Requests carry no id: an OK reply of the wrong size answers an earlier request whose reply
    // was never read, for example after a timeout.
    if (size === undefined || payload.length === size) return payload
  }
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

export function supported() {
  return typeof navigator !== 'undefined' && 'usb' in navigator
}

export class Calculator {
  #device
  #queue = Promise.resolve()
  #io = null

  constructor(device) {
    this.#device = device
  }

  get device() {
    return this.#device
  }

  static async choose() {
    const device = await navigator.usb.requestDevice({ filters: [{ vendorId: VENDOR_ID, productId: PRODUCT_ID }] })
    return new Calculator(device)
  }

  static async remembered() {
    const devices = await navigator.usb.getDevices()
    const device = devices.find((d) => d.vendorId === VENDOR_ID && d.productId === PRODUCT_ID)
    return device ? new Calculator(device) : null
  }

  async open() {
    const device = this.#device
    if (!device.opened) {
      try {
        await device.open()
      } catch (error) {
        if (error.name === 'SecurityError') {
          throw new Error('no permission to open the calculator: on Linux, install a udev rule for 0483:a291; on Windows, the WinUSB driver')
        }
        throw error
      }
    }
    // The system usually configured it on enumeration; setting it again would reset the bulk toggles.
    if (device.configuration === null) await device.selectConfiguration(1)
    const alternate = device.configuration.interfaces[0]?.alternate
    if (alternate?.interfaceClass !== VENDOR_CLASS) {
      throw new Error('the calculator is in DFU mode: restart it into LibreCalc')
    }
    if (this.#io) return
    if (!device.configuration.interfaces[0].claimed) await device.claimInterface(0)
    await this.#drain()
    this.#io = this.#transport()
  }

  // Discards replies to requests made before this page opened the calculator, such as one cut
  // short by a reload: they would otherwise answer the next requests.
  async #drain() {
    const device = this.#device
    for (;;) {
      const transfer = device.transferIn(ENDPOINT, 2048)
      let timer
      const idle = new Promise((resolve) => { timer = setTimeout(resolve, 100, null) })
      const result = await Promise.race([transfer, idle]).catch(() => undefined)
      clearTimeout(timer)
      if (result === null) {
        // Releasing the interface is the only way to cancel the transfer.
        await device.releaseInterface(0)
        await transfer.catch(() => {})
        await device.claimInterface(0)
        return
      }
      if (result?.status !== 'ok') {
        if (result?.status === 'stall') await device.clearHalt('in', ENDPOINT).catch(() => {})
        return
      }
    }
  }

  async close() {
    this.#io = null
    if (this.#device.opened) await this.#device.close().catch(() => {})
  }

  // Requests run one at a time; `timeout` is in milliseconds.
  request(protocol, command, options = {}) {
    const run = () => this.#request(protocol, command, options)
    const result = this.#queue.then(run, run)
    this.#queue = result.catch(() => {})
    return result
  }

  async #request(protocol, command, options) {
    await this.open()
    try {
      return await exchange(this.#io, protocol, command, options)
    } catch (error) {
      if (error instanceof TimeoutError) {
        // Closing is the only way to cancel the pending transfer; the next request opens it again.
        await this.close()
        throw new Error(`the calculator did not answer: ${protocol.notListening}`)
      }
      if (error.name === 'NetworkError' || error.name === 'NotFoundError') {
        throw new Error(`USB transfer failed: ${protocol.notListening}`)
      }
      throw error
    }
  }

  #transport() {
    const device = this.#device
    const check = async (result, direction) => {
      if (result.status === 'stall') {
        await device.clearHalt(direction, ENDPOINT).catch(() => {})
        throw new Error('the calculator stalled the transfer')
      }
      if (result.status !== 'ok') throw new Error(`USB transfer failed (${result.status})`)
      return result
    }
    return {
      write: async (bytes) => {
        await check(await device.transferOut(ENDPOINT, bytes), 'out')
      },
      read: async (length, timeout) => {
        let timer
        const expired = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new TimeoutError()), timeout)
        })
        try {
          const result = await check(await Promise.race([device.transferIn(ENDPOINT, length), expired]), 'in')
          return new Uint8Array(result.data.buffer, result.data.byteOffset, result.data.byteLength)
        } finally {
          clearTimeout(timer)
        }
      },
    }
  }
}
