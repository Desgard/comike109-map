// 外站图片:磁盘缓存,失败时给出可点开原链接的占位;点图全屏查看。
import { Image, type ImageProps } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { size, theme } from '../theme';
import { Txt } from './pixel';
import { openUrl } from './ui';
import { useI18n } from '../state/lang';

export function Thumb({ url, style, fit = 'cover' }: { url: string; style: ImageProps['style']; fit?: 'cover' | 'contain' }) {
  return (
    <Image
      source={url}
      style={[styles.thumb, style]}
      contentFit={fit}
      contentPosition="top"
      cachePolicy="disk"
      recyclingKey={url}
    />
  );
}

/** 从一张宣传图里裁出一块(网页对 Yostar 阵容海报就是这么做的)。 */
export function CropImage(props: { url: string; source: [number, number]; box: number[]; width: number }) {
  const [x, y, w, h] = props.box;
  const scale = props.width / w;
  return (
    <View style={[styles.thumb, { width: props.width, height: h * scale, overflow: 'hidden' }]}>
      <Image
        source={props.url}
        style={{ position: 'absolute', left: -x * scale, top: -y * scale, width: props.source[0] * scale, height: props.source[1] * scale }}
        contentFit="fill"
        cachePolicy="disk"
      />
    </View>
  );
}

export function Photo({ url, caption, onFail }: { url: string; caption: string; onFail?: () => void }) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  // 按图片实际比例撑开,过长/过宽的限幅
  const [ratio, setRatio] = useState(1);
  return (
    <View style={styles.figure}>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={caption}
        onPress={() => (failed ? openUrl(url) : setOpen(true))}
        style={[styles.frame, { aspectRatio: ratio }]}
      >
        {failed ? (
          <View style={styles.failed}>
            <Txt style={styles.failedText}>{t.notCached}</Txt>
          </View>
        ) : (
          <Image
            source={url}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            cachePolicy="disk"
            onLoad={({ source }) => source.height && setRatio(Math.min(2.2, Math.max(0.7, source.width / source.height)))}
            onError={() => (onFail ? onFail() : setFailed(true))}
          />
        )}
      </Pressable>
      <Txt style={{ color: theme.sub, fontSize: size.small, lineHeight: 19 }}>{caption}</Txt>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.viewer} onPress={() => setOpen(false)}>
          <Image source={url} style={styles.full} contentFit="contain" cachePolicy="disk" />
          <Txt style={[styles.viewerText, { paddingBottom: insets.bottom + 16 }]}>{t.tapToClose(caption)}</Txt>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  thumb: { backgroundColor: theme.sunken, borderWidth: 2, borderColor: theme.ink },
  figure: { flexBasis: '47%', flexGrow: 1, gap: 5, alignSelf: 'flex-start' },
  frame: { overflow: 'hidden', backgroundColor: theme.sunken, borderWidth: 2, borderColor: theme.ink },
  failed: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8 },
  failedText: { color: theme.sub, fontSize: size.small, textAlign: 'center', lineHeight: 20 },
  viewer: { flex: 1, backgroundColor: '#1A1230F5' },
  full: { flex: 1 },
  viewerText: { color: '#FFFFFF', textAlign: 'center', fontSize: size.small, paddingHorizontal: 24, paddingTop: 12 },
});
