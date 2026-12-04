import test from 'node:test';
import assert from 'node:assert/strict';
import { reportFileSlug, reportPdfFilename, transcriptPdfFilename } from '../src/lib/report-filename.js';

test('builds stable pdf filenames from candidate names', () => {
  assert.equal(reportFileSlug('Jordan Lee'), 'jordan-lee');
  assert.equal(reportPdfFilename('Avery Park'), 'hirelens-report-avery-park.pdf');
  assert.equal(reportPdfFilename(''), 'hirelens-report-candidate.pdf');
  assert.equal(transcriptPdfFilename('Jordan Lee'), 'hirelens-transcript-jordan-lee.pdf');
});