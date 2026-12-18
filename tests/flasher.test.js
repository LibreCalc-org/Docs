// SPDX-License-Identifier: GPL-3.0-only
// Checks the web flasher against LibreCalc's own tools. Needs a LibreCalc checkout with `make eadk`
// built (LIBRECALC, default ../LibreCalc), a built NWA-demo (NWA_DEMO, default ../NWA-demo), Python 3,
// ld.lld and llvm-objcopy; those tests are skipped when they are missing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { exchange, frame } from '../docs/.vitepress/flasher/usb.js'
import { elfToBinary, externalDataObject } from '../docs/.vitepress/flasher/elf.js'
import { installLca, installNwa, linkApp, parseHeader, readLca, relocate, HOME } from '../docs/.vitepress/flasher/lcnwa.js'
import { PYTHON, scriptName } from '../docs/.vitepress/flasher/lcpy.js'

const LIBRECALC = resolve(process.env.LIBRECALC ?? '../LibreCalc')
const NWA = join(resolve(process.env.NWA_DEMO ?? '../NWA-demo'), 'build/demo.nwa')
const EADK = join(LIBRECALC, 'build/eadk.a')
const native = existsSync(NWA) && existsSync(EADK) ? false : `needs ${NWA} and ${EADK}`
const work = mkdtempSync(join(tmpdir(), 'flasher-test-'))

function reply(magic, status, payload) {
  const out = new Uint8Array(9 + payload.length)
  out.set(new TextEncoder().encode(magic))
  out[4] = status
  new DataView(out.buffer).setUint32(5, payload.length, true)
  out.set(payload, 9)
  return out
}

// Answers each request with `replies.shift()`, in transfers of at most `length` bytes.
function mockTransport(replies) {
  const written = []
  let pending = new Uint8Array(0)
  return {
    written,
    write: async (bytes) => {
      written.push(bytes)
      pending = replies.shift()
    },
    read: async (length) => {
      if (!pending.length) throw new Error('read with nothing to read')
      assert.equal(length % 64, 0)
      const part = pending.subarray(0, length)
      pending = pending.subarray(length)
      return part
    },
  }
}

test('frames a request like lcpy.py', () => {
  assert.deepEqual([...frame('LCPY', 'P', 'a.py', new Uint8Array([1, 2]))],
    [...new TextEncoder().encode('LCPYP'), 4, 2, 0, 0, 0, ...new TextEncoder().encode('a.py'), 1, 2])
})

test('reads replies longer than a packet', async () => {
  const payload = new Uint8Array(1000).map((_, i) => i)
  const transport = mockTransport([reply('LCPY', 0, payload)])
  assert.deepEqual(await exchange(transport, PYTHON, 'G', { name: 'a.py' }), payload)
})

test('reports error statuses', async () => {
  const transport = mockTransport([reply('LCPY', 3, new TextEncoder().encode('x.py'))])
  await assert.rejects(exchange(transport, PYTHON, 'G', { name: 'x.py' }), /no such script \(x\.py\)/)
})

test('skips stale replies to earlier requests', async () => {
  const stale = reply('LCAP', 0, new TextEncoder().encode('901b0000 11192 LED Demo\n'))
  const address = reply('LCAP', 0, new Uint8Array([0, 0, 0x23, 0x90]))
  const transport = mockTransport([new Uint8Array([...stale, ...address])])
  const payload = await exchange(transport, HOME, 'I', { data: new Uint8Array(33), size: 4 })
  assert.deepEqual([...payload], [0, 0, 0x23, 0x90])
})

test('names scripts like lcpy.py', () => {
  assert.equal(scriptName('dir/snake'), 'snake.py')
  assert.equal(scriptName('snake.py'), 'snake.py')
})

function nativeLink(address, data) {
  const out = join(work, `native-${address}-${data ? 'data' : 'plain'}.bin`)
  execFileSync('python3', ['-c', `
import sys; sys.path.insert(0, sys.argv[1]); import lcnwa, pathlib
image, _, _ = lcnwa.link(pathlib.Path(sys.argv[2]), sys.argv[3] and pathlib.Path(sys.argv[3]), pathlib.Path(sys.argv[4]),
                         int(sys.argv[5]), int(sys.argv[5]) + 4 * 1024 * 1024, pathlib.Path(sys.argv[6]))
pathlib.Path(sys.argv[7]).write_bytes(image)
`, join(LIBRECALC, 'tools'), NWA, data ?? '', EADK, String(address), work, out])
  return new Uint8Array(readFileSync(out))
}

let runLLVM
async function wasmLink(address, data = null) {
  runLLVM ??= (await import('@yowasp/clang')).runLLVM
  return linkApp(runLLVM, { nwa: readFileSync(NWA), eadk: readFileSync(EADK), data, address })
}

test('links .nwa files in WebAssembly like lcnwa.py', { skip: native, timeout: 300_000 }, async () => {
  for (const address of [0, 0x90200000, 0x90410000]) {
    assert.deepEqual(await wasmLink(address), nativeLink(address), `at 0x${address.toString(16)}`)
  }
})

test('makes external data objects like llvm-objcopy', { skip: native }, () => {
  const data = new Uint8Array(1234).map((_, i) => i * 7)
  writeFileSync(join(work, 'input.dat'), data)
  execFileSync('llvm-objcopy', ['-I', 'binary', '-O', 'elf32-littlearm',
    '--rename-section', '.data=.rodata.eadk_external_data,alloc,load,readonly,data,contents',
    '--redefine-sym', '_binary_input_dat_start=_eadk_external_data_start',
    '--redefine-sym', '_binary_input_dat_size=_eadk_external_data_size',
    '--strip-symbol', '_binary_input_dat_end', 'input.dat', 'theirs.o'], { cwd: work })
  writeFileSync(join(work, 'ours.o'), externalDataObject(data))
  const symbols = (file) => execFileSync('llvm-nm', [join(work, file)]).toString()
  const section = (file) => execFileSync('llvm-readelf', ['-W', '-S', join(work, file)]).toString()
    .split('\n').find((line) => line.includes('.rodata.eadk_external_data')).replace(/^\s*\[\s*\d+\]/, '').split(/\s+/).filter((_, i) => i !== 3 && i !== 4).join(' ')
  assert.equal(symbols('ours.o'), symbols('theirs.o'))
  assert.equal(section('ours.o'), section('theirs.o'))
  const contents = (file) => execFileSync('llvm-objcopy', ['-O', 'binary', '-j', '.rodata.eadk_external_data', join(work, file), '-']).toString('hex')
  assert.equal(contents('ours.o'), contents('theirs.o'))
})

test('converts linked ELF files like llvm-objcopy', { skip: native, timeout: 300_000 }, async () => {
  runLLVM ??= (await import('@yowasp/clang')).runLLVM
  const elf = join(work, 'objcopy.elf')
  execFileSync('python3', ['-c', `
import sys; sys.path.insert(0, sys.argv[1]); import lcnwa, pathlib
pathlib.Path(sys.argv[2]).write_text(lcnwa.LINKER_SCRIPT.format(flash=0x90200000, flash_length=0x400000, ram=lcnwa.RAM_START, ram_length=lcnwa.RAM_LENGTH))
`, join(LIBRECALC, 'tools'), join(work, 'objcopy.ld')])
  execFileSync('ld.lld', ['--script', join(work, 'objcopy.ld'), '--gc-sections', '--allow-multiple-definition',
    '--undefined-glob', 'lc_*', '-z', 'execstack', NWA, EADK, '-o', elf])
  execFileSync('llvm-objcopy', ['-O', 'binary', elf, elf + '.bin'])
  assert.deepEqual(elfToBinary(new Uint8Array(readFileSync(elf))), new Uint8Array(readFileSync(elf + '.bin')))
})

test('relocates .lca files like lcnwa.py', { skip: native, timeout: 300_000 }, () => {
  const lcaPath = join(work, 'demo.lca')
  execFileSync('python3', [join(LIBRECALC, 'tools/lcnwa.py'), '--eadk', EADK, 'build', NWA, '-o', lcaPath])
  const { image, relocations } = readLca(new Uint8Array(readFileSync(lcaPath)))
  for (const address of [0x90200000, 0x90410000]) {
    assert.deepEqual(relocate(image, relocations, address), nativeLink(address))
  }
})

// Plays Home's side of an install, and returns the app it received.
function fakeHome(address) {
  const received = []
  let pending
  const answer = (payload = new Uint8Array(0)) => { pending = reply('LCAP', 0, payload) }
  const transport = {
    write: async (bytes) => {
      const command = String.fromCharCode(bytes[4])
      const data = bytes.subarray(10 + bytes[5])
      if (command === 'I') {
        received.push(data.subarray(0, 32))
        const reply = new Uint8Array(4)
        new DataView(reply.buffer).setUint32(0, address, true)
        answer(reply)
      } else if (command === 'F') {
        const reply = new Uint8Array(4)
        new DataView(reply.buffer).setUint32(0, address, true)
        answer(reply)
      } else {
        if (command === 'W') received.push(data.slice())
        answer()
      }
    },
    read: async (length) => {
      if (!pending.length) throw new Error('read with nothing to read')
      const part = pending.subarray(0, length)
      pending = pending.subarray(length)
      return part
    },
  }
  const calculator = { request: (protocol, command, options) => exchange(transport, protocol, command, options) }
  const image = () => new Uint8Array(Buffer.concat(received))
  return { calculator, image }
}

test('installs an .nwa at the address the calculator chooses', { skip: native, timeout: 300_000 }, async () => {
  const home = fakeHome(0x90230000)
  const stages = []
  await installNwa(home.calculator, ({ address }) => wasmLink(address), { onStatus: ({ stage }) => stages.push(stage) })
  assert.deepEqual(home.image(), nativeLink(0x90230000))
  assert.equal(parseHeader(home.image()).name, 'LED Demo')
  assert.deepEqual([...new Set(stages)], ['confirm', 'link', 'write', 'done'])
})

test('installs an .lca at the address the calculator chooses', { skip: native, timeout: 300_000 }, async () => {
  const lcaPath = join(work, 'install.lca')
  execFileSync('python3', [join(LIBRECALC, 'tools/lcnwa.py'), '--eadk', EADK, 'build', NWA, '-o', lcaPath])
  const home = fakeHome(0x90440000)
  await installLca(home.calculator, new Uint8Array(readFileSync(lcaPath)))
  assert.deepEqual(home.image(), nativeLink(0x90440000))
})
