import { StyleSheet, Text } from 'react-native';

import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { useTheme } from '@/theme';

/** One part of the policy: a heading and a few plain sentences. */
const POLICY: readonly { title: string; text: string }[] = [
  {
    title: 'In short',
    text: 'IT Tools works entirely on your device. It has no accounts, no analytics, no ads and no tracking, and it makes no network requests. Nothing you type, paste or pick is sent anywhere.',
  },
  {
    title: 'What is stored on your device',
    text: 'Only three things, in the app’s own storage: the tools you mark as favorites, whether the Tools tab lists tools by category or from A to Z, and the appearance chosen in Settings. Deleting the app removes all three, and unmarking a favorite removes it from the list. What you type into a tool is kept only while its screen is open.',
  },
  {
    title: 'Clipboard',
    text: 'The app puts text or an image on the clipboard only when you tap to copy it. It never reads the clipboard: pasting is up to you, with the system’s Paste command.',
  },
  {
    title: 'Files you pick',
    text: 'Some tools read a file you choose, such as a PDF to check its signatures. The file is read on your device and never uploaded, and the copy iOS gives the app is deleted when the tool is done with it. A file you save from the Base64 file converter goes to the share sheet, and the app removes its own temporary copy.',
  },
  {
    title: 'Device information',
    text: 'The device information tool reads details such as the model, system version and battery level to show them to you. They stay on the device; nothing that identifies you or the device, such as its name or an advertising ID, is read.',
  },
  {
    title: 'Web views',
    text: 'The Markdown and SVG previews show pages the app builds itself in a web view, and the user agent parser opens an empty page to read the web view’s User-Agent. These pages load nothing from the internet, and links in them do not open.',
  },
];

export default function PrivacyScreen() {
  const colors = useTheme();
  return (
    <Screen>
      {POLICY.map(({ title, text }) => (
        <Section key={title} title={title}>
          <Text style={[styles.text, { color: colors.text }]}>{text}</Text>
        </Section>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    lineHeight: 22,
  },
});
