import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthorAvatar } from '../../components/AuthorAvatar';
import { LuckyBubble } from '../../components/LuckyBubble';
import { Txt } from '../../components/pixel';
import { Sides } from '../../components/Sides';
import { Card, IconButton, LinkButton } from '../../components/ui';
import { AUTHORS } from '../../lib/authors';
import { useI18n } from '../../state/lang';
import { size, theme } from '../../theme';

export default function AuthorScreen() {
  return <Sides edges={['left', 'right']}><AuthorContent /></Sides>;
}

function AuthorContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, label } = useI18n();
  const author = AUTHORS.find((a) => a.id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/info'));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
        <IconButton icon="back" label={t.back} onPress={back} />
        <Txt style={styles.barTitle}>{author ? t.aboutAuthor(author.name) : t.aboutAuthors}</Txt>
      </View>
      {author ? (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
          <View style={styles.head}>
            <AuthorAvatar id={author.id} size={160} />
            <Txt style={styles.name}>{author.name}</Txt>
          </View>
          <LuckyBubble />
          <Card>
            <Txt style={styles.heading}>{t.accounts}</Txt>
            <View style={styles.links}>
              {author.links.map(([name, url]) => <LinkButton key={url} label={label(name)} url={url} />)}
            </View>
          </Card>
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 6 },
  barTitle: { flex: 1, color: theme.sub },
  content: { padding: 14, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' },
  head: { alignItems: 'center', gap: 10 },
  name: { fontSize: size.title, lineHeight: 31 },
  heading: { fontSize: size.large },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
