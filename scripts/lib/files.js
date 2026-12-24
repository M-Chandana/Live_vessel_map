import { rename, writeFile } from 'node:fs/promises';

// Writes beside the target and then renames, so a crash cannot leave half a file.
export async function save(file, content) {
  await writeFile(`${file}.partial`, content);
  await rename(`${file}.partial`, file);
}
