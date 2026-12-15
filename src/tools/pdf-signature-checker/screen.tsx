import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import type { SFSymbol } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { MenuButton } from '@/components/menu-button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceDigestBytes } from '@/crypto/device';
import { useTheme } from '@/theme';

import {
  MAX_FILE_BYTES,
  MAX_FILE_LABEL,
  checkPdf,
  formatFileSize,
  formatUtc,
  verdictLabel,
  type CertificateInfo,
  type SignatureReport,
  type Step,
} from './pdf-signature-checker';

type State =
  | { kind: 'idle' }
  | { kind: 'checking'; name: string }
  | { kind: 'error'; name: string | null; message: string }
  | { kind: 'done'; name: string; size: number; signatures: SignatureReport[] };

/** Lets the screen draw between steps. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Long enough for the busy state to be drawn before the work starts. */
const frame = () => new Promise<void>((resolve) => setTimeout(resolve, 16));

const PRIVACY_NOTE =
  `The PDF is read on this device only, never uploaded, and not kept after it is checked. Files up to ${MAX_FILE_LABEL}.`;

const TRUST_NOTE =
  'This checks that each signature matches the document and the certificate included with it. It does not check ' +
  'whether the signer is trusted or the certificate has been revoked: the app has no list of trusted authorities ' +
  'and makes no network requests.';

const STEP_ICONS: Record<Step['status'], SFSymbol> = {
  pass: 'checkmark.circle',
  fail: 'xmark.octagon',
  warn: 'exclamationmark.triangle',
  unknown: 'questionmark.circle',
};

const VERDICT_ICONS: Record<SignatureReport['verdict'], SFSymbol> = {
  valid: 'checkmark.seal',
  'valid-earlier-revision': 'exclamationmark.triangle',
  invalid: 'xmark.seal',
  unknown: 'questionmark.circle',
};

/**
 * Deletes the picked file. The picker imports a copy into the app's temporary folder (and is told not to make a second
 * one in the cache), so this removes the only copy the app holds; the original stays in Files.
 */
function discard(file: File) {
  try {
    if (file.exists) file.delete();
  } catch {
    // The copy is in the app's temporary folder, which iOS also clears.
  }
}

/** A file over the size limit, refused before it is read. */
class TooLargeError extends Error {}

export function PdfSignatureCheckerScreen() {
  const colors = useTheme();
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [selected, setSelected] = useState(0);
  // Each check gets a number; a result is shown only if it is still the latest and the screen is still open.
  const latest = useRef(0);

  useEffect(() => {
    const runs = latest;
    return () => {
      runs.current++;
    };
  }, []);

  async function choose() {
    const picked = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: false, multiple: false });
    if (picked.canceled || picked.assets.length === 0) return;
    const asset = picked.assets[0];
    const run = ++latest.current;
    setState({ kind: 'checking', name: asset.name });
    setSelected(0);
    const file = new File(asset.uri);
    try {
      if (asset.size !== undefined && asset.size > MAX_FILE_BYTES) {
        throw new TooLargeError(`This file is ${formatFileSize(asset.size)}. The largest file this tool reads is ${MAX_FILE_LABEL}.`);
      }
      await frame();
      const bytes = await file.bytes();
      discard(file);
      const result = await checkPdf(bytes, deviceDigestBytes, pause);
      if (run !== latest.current) return;
      setState(
        result.kind === 'error'
          ? { kind: 'error', name: asset.name, message: result.message }
          : { kind: 'done', name: asset.name, size: result.fileSize, signatures: result.signatures },
      );
    } catch (error) {
      if (run !== latest.current) return;
      const message =
        error instanceof TooLargeError
          ? error.message
          : `The file could not be checked: ${error instanceof Error ? error.message : String(error)}`;
      setState({ kind: 'error', name: asset.name, message });
    } finally {
      discard(file);
    }
  }

  const checking = state.kind === 'checking';
  const done = state.kind === 'done' ? state : null;
  const signature = done?.signatures[Math.min(selected, done.signatures.length - 1)] ?? null;

  return (
    <Screen>
      <Section title="Document" footer={PRIVACY_NOTE}>
        <ListRow
          icon="doc"
          iconTone="neutral"
          title={state.kind === 'idle' ? 'No PDF chosen' : (state.name ?? 'PDF')}
          subtitle={
            done
              ? `${formatFileSize(done.size)}, ${done.signatures.length} signature${done.signatures.length === 1 ? '' : 's'}`
              : checking
                ? 'Checking…'
                : state.kind === 'idle'
                  ? 'Pick a signed PDF from Files'
                  : undefined
          }
          trailing={checking ? <ActivityIndicator color={colors.textSecondary} /> : undefined}
        />
      </Section>

      <View style={styles.actions}>
        <Button title={state.kind === 'idle' ? 'Choose PDF' : 'Choose another PDF'} disabled={checking} onPress={choose} />
      </View>

      {state.kind === 'error' ? <SectionFooter danger>{state.message}</SectionFooter> : null}

      {done ? (
        <>
          <Section title="Signatures" footer={TRUST_NOTE}>
            {done.signatures.map((report, index) => (
              <ListRow
                key={index}
                icon={VERDICT_ICONS[report.verdict]}
                title={report.signer ?? `Signature ${index + 1}`}
                subtitle={`${done.signatures.length > 1 ? `${index + 1} of ${done.signatures.length}: ` : ''}${verdictLabel(report.verdict)}`}
              />
            ))}
          </Section>

          {done.signatures.length > 1 ? (
            <Section>
              <OptionRow label="Show">
                <MenuButton
                  label="Signature to show"
                  options={done.signatures.map((report, index) => ({
                    value: String(index),
                    label: `Signature ${index + 1}${report.signer ? `: ${report.signer}` : ''}`,
                  }))}
                  value={String(Math.min(selected, done.signatures.length - 1))}
                  onChange={(value) => setSelected(Number(value))}
                />
              </OptionRow>
            </Section>
          ) : null}

          {signature ? <SignatureDetails report={signature} number={Math.min(selected, done.signatures.length - 1) + 1} /> : null}
        </>
      ) : null}
    </Screen>
  );
}

function StepRow({ step }: { step: Step }) {
  return <ListRow icon={STEP_ICONS[step.status]} title={step.title} subtitle={step.detail} />;
}

function SignatureDetails({ report, number }: { report: SignatureReport; number: number }) {
  const { copiedKey, copy } = useCopy();
  const rows: { key: string; label: string; value: string; note?: string }[] = [];
  const add = (key: string, label: string, value: string | null, note?: string) => {
    if (value !== null && value !== '') rows.push({ key, label, value, note });
  };
  add('signer', 'Signer', report.signer);
  if (report.nameInPdf !== report.signer) add('name', 'Name in the PDF', report.nameInPdf);
  add(
    'time',
    'Signing time claimed in the PDF',
    report.claimedTime ? formatUtc(report.claimedTime) : report.claimedTimeText,
    report.claimedTime ? undefined : 'Not a readable date',
  );
  add('signed-time', 'Signing time in the signature', report.signedAttributeTime ? formatUtc(report.signedAttributeTime) : null);
  add('reason', 'Reason', report.reason);
  add('location', 'Location', report.location);
  add('contact', 'Contact', report.contactInfo);
  add('field', 'Field', report.fieldName);
  add('sub-filter', 'Sub-filter', report.subFilter, report.isTimestamp ? 'A document timestamp' : undefined);
  add('digest', 'Digest algorithm', report.digestAlgorithm);
  add('algorithm', 'Signature algorithm', report.signatureAlgorithm);
  add('range', 'Byte range', report.byteRange.length > 0 ? report.byteRange.join(' ') : null);

  return (
    <>
      <Section
        title={`Signature ${number} checks`}
        footer={
          report.hasTimestampToken
            ? 'The signature carries a timestamp from a timestamp authority. It is not checked.'
            : "Times are the signer's own claim: there is no timestamp from a timestamp authority."
        }>
        <StepRow step={report.integrity} />
        <StepRow step={report.signatureValue} />
        <StepRow step={report.coverage} />
      </Section>

      <Section title={`Signature ${number} details`}>
        {rows.map((row) => (
          <ValueRow
            key={row.key}
            label={row.label}
            layout="stacked"
            value={row.value}
            note={row.note}
            copied={copiedKey === row.key}
            onCopy={() => copy(row.key, row.value)}
          />
        ))}
      </Section>

      {report.certificates.length === 0 ? (
        <SectionFooter>The signature includes no certificates.</SectionFooter>
      ) : (
        report.certificates.map((certificate, index) => (
          <CertificateSection
            key={certificate.sha256}
            title={index === 0 ? 'Signer certificate' : `Certificate ${index + 1} in the chain`}
            certificate={certificate}
            copyPrefix={`certificate-${index}`}
            copiedKey={copiedKey}
            copy={copy}
          />
        ))
      )}
    </>
  );
}

function CertificateSection({
  title,
  certificate,
  copyPrefix,
  copiedKey,
  copy,
}: {
  title: string;
  certificate: CertificateInfo;
  copyPrefix: string;
  copiedKey: string | null;
  copy: (key: string, text: string) => Promise<void>;
}) {
  const rows: [string, string, string?][] = [
    ['Subject', certificate.subject],
    ['Issuer', certificate.issuer, certificate.selfSigned ? 'Self-signed: the subject issued it' : undefined],
    ['Valid from', formatUtc(certificate.notBefore)],
    ['Valid until', formatUtc(certificate.notAfter)],
    ['Serial number', certificate.serial],
    ['Key', certificate.key],
    ['SHA-256 fingerprint', certificate.sha256],
  ];
  return (
    <Section title={title}>
      {rows.map(([label, value, note]) => {
        const key = `${copyPrefix}-${label}`;
        return (
          <ValueRow
            key={key}
            label={label}
            layout="stacked"
            value={value}
            note={note}
            copied={copiedKey === key}
            onCopy={() => copy(key, value)}
          />
        );
      })}
    </Section>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
