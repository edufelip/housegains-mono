import { SUPPORTED_LOCALES } from '../../localization/core';
import { HOUSEGAINS_DICTIONARIES } from '../../localization/housegains/catalog';

const cell = (value: string) => value.replaceAll('|', '\\|').replaceAll('\n', '<br>');
const rows = Object.keys(HOUSEGAINS_DICTIONARIES['en-US'])
  .sort()
  .map(
    (key) =>
      `| \`${key}\` | ${SUPPORTED_LOCALES.map((locale) => cell(HOUSEGAINS_DICTIONARIES[locale][key])).join(' | ')} |`,
  );
export const copyTable = [
  '# HouseGains localized copy',
  '',
  'Active app copy in English, Portuguese, Spanish, French, German and Italian. Generated from locale dictionaries; edit those dictionaries, then run this script. Household/member names and custom task content remain user-authored data.',
  '',
  `| Key | ${SUPPORTED_LOCALES.join(' | ')} |`,
  `| ${Array(SUPPORTED_LOCALES.length + 1)
    .fill('---')
    .join(' | ')} |`,
  ...rows,
  '',
].join('\n');
