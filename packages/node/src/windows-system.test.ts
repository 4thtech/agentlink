// Windows system programs by full path: a plain `X:\Windows` SystemRoot is used, then a plain
// windir; anything else falls back to C:\Windows.
import { describe, expect, it } from 'vitest';
import { plainWindowsRoot, windowsRoot, windowsSystemProgram } from './windows-system.js';

describe('windowsSystemProgram', () => {
  it('uses a plain SystemRoot (either spelling of the variable)', () => {
    expect(windowsSystemProgram('cmd.exe', { SystemRoot: 'D:\\Windows' })).toBe(
      'D:\\Windows\\System32\\cmd.exe',
    );
    expect(windowsSystemProgram('tasklist.exe', { SYSTEMROOT: 'c:\\WINDOWS' })).toBe(
      'c:\\WINDOWS\\System32\\tasklist.exe',
    );
  });

  it('uses a plain windir when SystemRoot is missing or not plain', () => {
    expect(windowsSystemProgram('cmd.exe', { windir: 'E:\\Windows' })).toBe(
      'E:\\Windows\\System32\\cmd.exe',
    );
    expect(windowsRoot({ SystemRoot: 'C:\\Temp\\Windows', WINDIR: 'F:\\WINDOWS' })).toBe(
      'F:\\WINDOWS',
    );
    // A plain SystemRoot wins over windir.
    expect(windowsRoot({ SystemRoot: 'D:\\Windows', windir: 'E:\\Windows' })).toBe('D:\\Windows');
  });

  it('checks windir with the same plain-path rule', () => {
    for (const odd of ['', 'Windows', 'C:\\Windows\\..\\Temp', '\\\\server\\share\\Windows']) {
      expect(plainWindowsRoot({ windir: odd })).toBeUndefined();
      expect(windowsRoot({ SystemRoot: 'nope', windir: odd })).toBe('C:\\Windows');
    }
  });

  it('falls back to C:\\Windows when SystemRoot is missing or not plain', () => {
    for (const odd of [
      undefined,
      '',
      'Windows',
      '.\\Windows',
      'C:\\Windows\\',
      'C:\\Windows\\..\\Temp',
      'C:\\Users\\me\\Windows',
      '\\\\server\\share\\Windows',
      'C:/Windows',
    ]) {
      expect(plainWindowsRoot({ SystemRoot: odd })).toBeUndefined();
      expect(windowsRoot({ SystemRoot: odd })).toBe('C:\\Windows');
      expect(windowsSystemProgram('rundll32.exe', { SystemRoot: odd })).toBe(
        'C:\\Windows\\System32\\rundll32.exe',
      );
    }
  });
});
