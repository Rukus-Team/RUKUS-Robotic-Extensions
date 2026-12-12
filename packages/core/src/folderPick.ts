/* folderPick.ts - RUKUS Robotic Extensions
 * Which controller files a folder Fetch or Pull takes, and how many working files a Pull may replace.
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version (folderCommand lists and reads on one login; Pull asks before connecting)
 * Known issues: none
 */
import { isCompiledProgram, isSnapshotDataFile, isSnapshotProgramFile } from './robotContainers';

/** Where a folder action is scoped: a set of names, a scope, or (neither) the working files under a folder. */
export interface FolderPick {
  names?: readonly string[];
  scope?: 'programs' | 'data' | 'all';
}

/** True for a controller file the folder action takes; `localNames` are the upper-cased working files under the folder. */
export function folderPicker(pick: FolderPick, localNames: ReadonlySet<string>): (name: string) => boolean {
  if (pick.scope === 'programs') return isSnapshotProgramFile;
  if (pick.scope === 'data') return isSnapshotDataFile;
  if (pick.scope) return () => true;
  if (pick.names) {
    const want = new Set(pick.names.map(n => n.toUpperCase()));
    return name => want.has(name.toUpperCase());
  }
  return name => localNames.has(name.toUpperCase());
}

/**
 * How many working files a Pull may replace, known before any connection: the picked working
 * files that are not compiled programs. An upper bound - only those the robot also has are replaced.
 */
export function pullCandidates(localNames: Iterable<string>, picker: (name: string) => boolean): number {
  let count = 0;
  for (const name of localNames) if (picker(name) && !isCompiledProgram(name)) count++;
  return count;
}
