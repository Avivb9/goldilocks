import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, Download, FileUp, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  COLUMN_LABEL,
  countAlreadyImported,
  CSV_TEMPLATE,
  downloadText,
  MAX_CSV_ROWS,
  OPTIONAL_COLUMNS,
  parseResponsesCsv,
  PRICE_COLUMNS,
  type ColumnKey,
  type ColumnMap,
  type CsvParseResult,
} from '../logic/csv';
import { count } from '../lib/counts';
import { num, typedPrice } from '../logic/format';
import { learnFeatures } from '../logic/pack';
import { NEW_PROJECT, projectHref } from '../logic/project';
import { SAMPLE_IMPORT_BLOCKED } from '../logic/sample';
import { SEGMENT_LABEL, type Segment, type Study } from '../logic/types';
import { useStore } from '../store/useStore';
import { Badge, Button, FieldError, Label, Modal, Select, Textarea } from './ui';

/** A project made from a CSV never published a survey, so it has no link and no target to reach. */
export function hasSurvey(s: Study): boolean {
  return !!s.sample || !!s.live || s.status === 'fielding';
}

export function ImportCsvModal({ study, open, onClose }: { study: Study; open: boolean; onClose: () => void }) {
  const addResponses = useStore((s) => s.addResponses);
  const updateStudy = useStore((s) => s.updateStudy);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [defaultSegment, setDefaultSegment] = useState<Segment>('mid');
  const [result, setResult] = useState<CsvParseResult | null>(null);
  const [drag, setDrag] = useState(false);
  /** Set once someone picks the columns by hand. */
  const [mapping, setMapping] = useState<ColumnMap | undefined>();
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setText('');
    setFileName(null);
    setResult(null);
    setMapping(undefined);
  };
  const close = () => {
    reset();
    onClose();
  };
  const parse = (t: string, seg = defaultSegment, columns = mapping) => {
    setText(t);
    setResult(t.trim() ? parseResponsesCsv(t, { defaultSegment: seg, idPrefix: `${study.id}-${Date.now().toString(36)}`, mapping: columns }) : null);
  };
  const pickColumn = (key: ColumnKey, column: string) => {
    if (!result) return;
    // One column can't hold two prices, so picking it here takes it away from where it was.
    const next = Object.fromEntries(Object.entries(result.mapping).filter(([k, c]) => k !== key && c !== column)) as ColumnMap;
    if (column) next[key] = column;
    setMapping(next);
    parse(text, defaultSegment, next);
  };
  const readFile = (f: File) => {
    if (!/\.(csv|txt)$/i.test(f.name) && f.type && !f.type.includes('csv') && !f.type.includes('text')) {
      toast(`${f.name} isn't a CSV file`, 'error');
      return;
    }
    setFileName(f.name);
    f.text()
      .then((t) => {
        if (t.trim()) return parse(t);
        setFileName(null);
        toast(`${f.name} is empty.`, 'error');
      })
      .catch(() => {
        setFileName(null);
        toast(`${f.name} could not be opened. Close it in other programs and try again.`, 'error');
      });
  };

  const pickColumns = !!result && !result.headerError && (result.missing.length > 0 || result.guessed || !!mapping || (result.totalRows > 0 && result.valid.length === 0));
  const otherCurrency = result?.currencies.find((c) => c !== study.currency);
  const repeats = result ? countAlreadyImported(study.responses, result.valid) : 0;

  const confirm = () => {
    if (!result || result.valid.length === 0) return;
    const learned = learnFeatures(study, result.features, result.valid);
    if (!addResponses(study.id, learned.answers)) {
      toast(SAMPLE_IMPORT_BLOCKED, 'error');
      return;
    }
    void count('csv_imported', study);
    if (result.features.length) updateStudy(study.id, { asks: learned.asks, ...(learned.pack ? { pack: learned.pack } : {}) });
    toast(`Imported ${num(result.valid.length)} ${result.valid.length === 1 ? 'answer' : 'answers'}`);
    close();
    // Imported answers need no survey link, so a draft goes straight to its result.
    if (study.status === 'draft') {
      const now = new Date().toISOString();
      updateStudy(study.id, { status: 'completed', completedAt: now, targetResponses: study.responses.length + result.valid.length });
      navigate(projectHref(study.id, 'range'));
    }
  };

  if (study.sample) {
    return (
      <Modal
        open={open}
        onClose={close}
        title="Use your own project for this"
        description={SAMPLE_IMPORT_BLOCKED}
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                close();
                navigate(NEW_PROJECT);
              }}
            >
              Create your own project
            </Button>
          </>
        }
      >
        <p className="text-[13.5px] leading-relaxed text-ink-2">
          Name the plan you are pricing, then choose “I already have answers”. Your answers and the simulated ones never mix.
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={close}
      width="max-w-2xl"
      title="Import answers (CSV)"
      description={`One row for each person, with four prices in ${study.currency} ${study.billing === 'annual' ? 'a year' : 'a month'}: too cheap, cheap, expensive and too expensive. Company size and features are optional, and the template shows how to write them.`}
      footer={
        <>
          {/* Rows that can be imported need no template, and on a phone there is no room for it. */}
          {!result?.valid.length && (
            <Button variant="ghost" icon={<Download size={14} />} onClick={() => downloadText('goldilocks-answers-template.csv', CSV_TEMPLATE)} className="mr-auto">
              Get a template
            </Button>
          )}
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!result || result.valid.length === 0} onClick={confirm}>
            {result && result.valid.length ? `Import ${num(result.valid.length)} answer${result.valid.length === 1 ? '' : 's'}` : 'Import'}
          </Button>
        </>
      }
    >
      {!result ? (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const f = e.dataTransfer.files[0];
              if (f) readFile(f);
            }}
            onClick={() => fileRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              fileRef.current?.click();
            }}
            className={clsx(
              'flex cursor-pointer flex-col items-center justify-center rounded-[10px] border-2 border-dashed px-6 py-9 text-center transition-colors',
              drag ? 'border-brand-500 bg-brand-50' : 'border-line-strong bg-canvas hover:border-brand-400',
            )}
          >
            <Upload size={22} className="text-brand-700" />
            <div className="mt-2 text-[14px] font-medium">Drop a CSV here, or click to browse</div>
            <div className="mt-0.5 text-[12px] text-muted">Up to {num(MAX_CSV_ROWS)} rows</div>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv,text/plain"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) readFile(f);
                e.target.value = '';
              }}
            />
          </div>
          <div>
            <Label htmlFor="csv-paste">Or paste the rows, with the column names first</Label>
            <Textarea
              id="csv-paste"
              rows={4}
              placeholder={'tooCheap,cheap,expensive,tooExpensive,segment\n40,60,95,130,Mid-market'}
              className="font-mono text-[12px]"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="mt-2 flex justify-end">
              <Button size="sm" disabled={!text.trim()} onClick={() => parse(text)} icon={<FileUp size={14} />}>
                Check the rows
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {result.headerError ? (
            <div className="flex items-start gap-2.5 rounded-[10px] bg-dear-wash p-3 text-[13px] text-dear-deep ring-1 ring-dear-line">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold">{result.headerError}</div>
                {result.columns.length > 0 && <div className="mt-0.5 break-words">Columns in your file: {result.columns.join(', ')}.</div>}
              </div>
            </div>
          ) : (
            <>
              {pickColumns && (
                <div className="rounded-[10px] border border-line-strong p-4">
                  <div className="text-[13.5px] font-semibold">{result.missing.length > 0 ? 'Which column holds each price?' : 'Check the columns'}</div>
                  <p className="mt-0.5 text-[12.5px] text-muted">
                    {result.missing.length > 0
                      ? `Still to choose: ${result.missing.map((k) => COLUMN_LABEL[k].toLowerCase()).join(', ')}.`
                      : 'We matched these from the names in your file. Change any that are wrong.'}
                  </p>
                  <div className="mt-3 grid gap-x-4 gap-y-3 sm:grid-cols-2">
                    {[...PRICE_COLUMNS, ...OPTIONAL_COLUMNS].map((k) => (
                      <div key={k} className="min-w-0">
                        <Label htmlFor={`csv-col-${k}`}>{COLUMN_LABEL[k]}</Label>
                        <Select id={`csv-col-${k}`} className="h-9 w-full" value={result.mapping[k] ?? ''} onChange={(e) => pickColumn(k, e.target.value)}>
                          <option value="">{OPTIONAL_COLUMNS.includes(k) ? 'Not in this file' : 'Choose a column'}</option>
                          {result.columns.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </Select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {result.missing.length === 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                {fileName && <span className="font-medium text-ink">{fileName}</span>}
                <Badge tone="green">
                  <CheckCircle2 size={12} /> {num(result.valid.length)} ready to import
                </Badge>
                {result.errors.length > 0 && (
                  <Badge tone="red">
                    <AlertTriangle size={12} /> {num(result.errors.length)} will be skipped
                  </Badge>
                )}
                <span className="text-muted">out of {num(result.totalRows)} {result.totalRows === 1 ? 'row' : 'rows'}</span>
              </div>
              )}
              {otherCurrency && (
                <FieldError>
                  The file has prices in {otherCurrency} and this project is in {study.currency}. The numbers are imported as they are, without converting them.
                </FieldError>
              )}
              {repeats > 0 && (
                <FieldError>
                  {repeats === result.valid.length
                    ? `All ${num(repeats)} of these answers are already in this project. Importing them again counts each person twice.`
                    : `${num(repeats)} of these answers ${repeats === 1 ? 'is' : 'are'} already in this project and would be counted twice.`}
                </FieldError>
              )}
              {!result.hasSegment && result.missing.length === 0 && (
                <div className="flex items-center gap-3 rounded-[10px] bg-sunken p-3 text-[13px]">
                  <label htmlFor="csv-segment" className="text-ink-2">
                    No company size. Count these answers as
                  </label>
                  <Select
                    id="csv-segment"
                    className="h-8 w-40"
                    value={defaultSegment}
                    onChange={(e) => {
                      const seg = e.target.value as Segment;
                      setDefaultSegment(seg);
                      parse(text, seg);
                    }}
                  >
                    {(['smb', 'mid', 'ent'] as Segment[]).map((s) => (
                      <option key={s} value={s}>
                        {SEGMENT_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              {result.features.length > 0 && (
                <p className="text-[13px] leading-relaxed text-ink-2">
                  Features found: {result.features.slice(0, 8).join(', ')}
                  {result.features.length > 8 ? ` and ${num(result.features.length - 8)} more` : ''}. They are used in Packages.
                </p>
              )}
              {result.errors.length > 0 && (
                <div className="max-h-32 overflow-y-auto rounded-[10px] border border-dear-line bg-surface scrollbar-thin">
                  {result.errors.slice(0, 50).map((e) => (
                    <div key={e.row} className="flex gap-3 border-b border-dear-line px-3 py-1.5 text-[12px] last:border-0">
                      <span className="w-14 shrink-0 font-medium text-dear-deep tabular">Row {e.row}</span>
                      <span className="text-ink-2">{e.message}</span>
                    </div>
                  ))}
                  {result.errors.length > 50 && <div className="px-3 py-1.5 text-[12px] text-muted">…and {result.errors.length - 50} more</div>}
                </div>
              )}
              {result.valid.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[12px] font-medium text-muted">First {Math.min(6, result.valid.length)} of the answers to import</div>
                  <div className="overflow-x-auto rounded-[10px] border border-line">
                    <table className="w-full text-[13px] tabular">
                      <thead className="bg-sunken text-left text-[11.5px] text-muted">
                        <tr>
                          <th className="px-2.5 py-1.5 font-medium sm:px-3">Company size</th>
                          <th className="px-1.5 py-1.5 text-right font-medium sm:px-3">Too cheap</th>
                          <th className="px-1.5 py-1.5 text-right font-medium sm:px-3">Cheap</th>
                          <th className="px-1.5 py-1.5 text-right font-medium sm:px-3">Expensive</th>
                          <th className="px-1.5 py-1.5 text-right font-medium sm:px-3">Too expensive</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.valid.slice(0, 6).map((r) => (
                          <tr key={r.id} className="border-t border-line">
                            <td className="px-2.5 py-1.5 sm:px-3">{SEGMENT_LABEL[r.segment]}</td>
                            <td className="px-1.5 py-1.5 text-right sm:px-3">{typedPrice(r.tooCheap, study.currency)}</td>
                            <td className="px-1.5 py-1.5 text-right sm:px-3">{typedPrice(r.cheap, study.currency)}</td>
                            <td className="px-1.5 py-1.5 text-right sm:px-3">{typedPrice(r.expensive, study.currency)}</td>
                            <td className="px-2.5 py-1.5 text-right sm:px-3">{typedPrice(r.tooExpensive, study.currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
          <button onClick={reset} className="text-[14px] font-semibold text-pine underline underline-offset-4">
            Choose a different file
          </button>
        </div>
      )}
    </Modal>
  );
}
