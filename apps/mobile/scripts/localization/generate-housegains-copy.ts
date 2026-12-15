import { writeFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { copyTable } from './copy-table';

writeFileSync(
  fileURLToPath(new URL('../../docs/screens/housegains-localized-copy.md', import.meta.url)),
  copyTable,
);
