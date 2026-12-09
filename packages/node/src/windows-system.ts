// Windows system programs by full path. A program named without a folder may be looked up in the
// current folder before PATH, so the programs Windows ships (cmd.exe, rundll32.exe, tasklist.exe,
// reg.exe, explorer.exe) are started from the Windows folder: `%SystemRoot%` when it is a plain
// `X:\Windows`, else `%windir%` under the same rule, else `C:\Windows`. Other values are not used.
import process from 'node:process';

type Env = Readonly<Record<string, string | undefined>>;

const WINDOWS_ROOT = /^[A-Za-z]:\\Windows$/i;

/** The Windows folder used when neither SystemRoot nor windir is a plain `X:\Windows`. */
export const DEFAULT_WINDOWS_ROOT = 'C:\\Windows';

const plain = (value: string | undefined): string | undefined =>
  typeof value === 'string' && WINDOWS_ROOT.test(value) ? value : undefined;

/** `%SystemRoot%`, else `%windir%`, when it is a plain `X:\Windows`; else `undefined`. */
export function plainWindowsRoot(env: Env = process.env): string | undefined {
  return plain(env['SystemRoot'] ?? env['SYSTEMROOT']) ?? plain(env['windir'] ?? env['WINDIR']);
}

/** The Windows folder: a plain `%SystemRoot%` or `%windir%`, else `C:\Windows`. */
export function windowsRoot(env: Env = process.env): string {
  return plainWindowsRoot(env) ?? DEFAULT_WINDOWS_ROOT;
}

/** The full path of a program in the Windows `System32` folder, e.g. `cmd.exe`. */
export function windowsSystemProgram(name: string, env: Env = process.env): string {
  return `${windowsRoot(env)}\\System32\\${name}`;
}
