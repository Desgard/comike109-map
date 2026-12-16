// 全屏看图:双指缩放、放大后拖动,点一下关闭,长按出操作菜单。所有点图放大的入口共用(经 RemoteImage 的 Photo)。
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Animated, type LayoutChangeEvent, Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useCompetingGestures, useLongPressGesture, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sourceName } from '../lib/imageSource';
import { canSaveToPhotos, saveToPhotos } from '../lib/saveImage';
import { NO_ZOOM, panZoom, pinchZoom, type Zoom } from '../lib/zoom';
import { size, theme } from '../theme';
import { PixelBox, Txt } from './pixel';
import { Button } from './ui';
import { useI18n } from '../state/lang';

interface Props {
  url: string;
  caption: string;
  /** 这张图的公开来源页;没有可信来源传空,菜单里就不出现「打开图片来源」 */
  source?: string;
  onClose: () => void;
}

export function ImageViewer({ visible, ...props }: Props & { visible: boolean }) {
  const [menu, setMenu] = useState(false);
  const close = () => {
    setMenu(false);
    props.onClose();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => (menu ? setMenu(false) : close())}>
      {/* 安卓的 Modal 是独立窗口,手势要有自己的根 */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Viewer {...props} onClose={close} menu={menu} setMenu={setMenu} />
      </GestureHandlerRootView>
    </Modal>
  );
}

function Viewer({ url, caption, source, onClose, menu, setMenu }: Props & { menu: boolean; setMenu: (open: boolean) => void }) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const [problem, setProblem] = useState('');
  const [denied, setDenied] = useState(false);
  const saving = useRef(false);
  const save = async () => {
    setMenu(false);
    if (saving.current) return;
    saving.current = true;
    setDenied(false);
    setProblem(t.imageSaving);
    const result = await saveToPhotos(url);
    saving.current = false;
    setDenied(result === 'denied');
    setProblem({ saved: t.imageSaved, denied: t.imageSaveDenied, download: t.imageDownloadFailed, failed: t.imageSaveFailed }[result]);
  };
  // Modal 关闭时本组件会卸载,所以每次打开都从原始大小开始
  const zoom = useRef<Zoom>(NO_ZOOM);
  const view = useRef({ width: 0, height: 0 });
  const image = useRef<{ width: number; height: number } | null>(null);
  const [anim] = useState(() => ({ scale: new Animated.Value(1), x: new Animated.Value(0), y: new Animated.Value(0) }));
  const apply = (next: Zoom) => {
    zoom.current = next;
    anim.scale.setValue(next.scale);
    anim.x.setValue(next.x);
    anim.y.setValue(next.y);
  };

  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: (e) => view.current.width && apply(pinchZoom(zoom.current, e.scaleChange, e.focalX, e.focalY, view.current, image.current)),
  });
  const pan = usePanGesture({
    runOnJS: true,
    averageTouches: true,
    onUpdate: (e) => view.current.width && apply(panZoom(zoom.current, e.changeX, e.changeY, view.current, image.current)),
  });
  const longPress = useLongPressGesture({ runOnJS: true, minDuration: 400, onActivate: () => setMenu(true) });
  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (e) => {
      if (!e.canceled) onClose();
    },
  });
  const gesture = useCompetingGestures(useSimultaneousGestures(pinch, pan), longPress, tap);

  const open = (target: string) => {
    setMenu(false);
    setProblem('');
    Linking.openURL(target).catch(() => setProblem(t.imageOpenFailed));
  };
  const onLayout = (e: LayoutChangeEvent) => {
    view.current = { width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height };
    apply(NO_ZOOM);
  };

  return (
    <View style={styles.viewer}>
      <GestureDetector gesture={gesture}>
        <View
          style={styles.stage}
          collapsable={false}
          onLayout={onLayout}
          accessible
          accessibilityRole="image"
          accessibilityLabel={caption}
          accessibilityActions={[{ name: 'activate' }, { name: 'longpress', label: t.imageActions }]}
          onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'longpress' ? setMenu(true) : onClose())}
          onAccessibilityEscape={onClose}
        >
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: anim.x }, { translateY: anim.y }, { scale: anim.scale }] }]}>
            <Image
              source={url}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              cachePolicy="disk"
              onLoad={(e) => (image.current = { width: e.source.width, height: e.source.height })}
            />
          </Animated.View>
        </View>
      </GestureDetector>
      <Pressable accessible={false} onPress={onClose} style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        {problem ? <Txt style={styles.problem} accessibilityLiveRegion="polite">{problem}</Txt> : null}
        {denied ? <Button label={t.calOpenSettings} color={theme.card} onPress={() => Linking.openSettings()} /> : null}
        <Txt style={styles.text}>{t.tapToClose(caption)}</Txt>
        <Txt style={styles.hint}>{t.imageHint}</Txt>
      </Pressable>
      {menu ? (
        <Pressable accessible={false} style={[styles.shade, { paddingBottom: insets.bottom + 16 }]} onPress={() => setMenu(false)}>
          <Pressable accessible={false} style={styles.menu} onPress={() => {}}>
            <View accessibilityViewIsModal>
              <PixelBox color={theme.bg} contentStyle={styles.items}>
                <Txt style={styles.title} numberOfLines={2}>{caption}</Txt>
                {canSaveToPhotos ? (
                  <Button label={t.imageSave} color={theme.yellow} onPress={save} />
                ) : (
                  <>
                    <Button label={t.imageOpenToSave} color={theme.yellow} onPress={() => open(url)} />
                    <Txt style={styles.note}>{t.imageSaveNote}</Txt>
                  </>
                )}
                {source ? (
                  <>
                    <Button label={t.imageOpenSource} icon="link" color={theme.pink} onPress={() => open(source)} />
                    <Txt style={styles.note}>{sourceName(source)}</Txt>
                  </>
                ) : null}
                <Button label={t.imageCancel} color={theme.card} onPress={() => setMenu(false)} />
              </PixelBox>
            </View>
          </Pressable>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: '#1A1230F5' },
  stage: { flex: 1, overflow: 'hidden' },
  footer: { paddingHorizontal: 24, paddingTop: 12, gap: 4 },
  text: { color: '#FFFFFF', textAlign: 'center', fontSize: size.small },
  hint: { color: '#FFFFFFA0', textAlign: 'center', fontSize: size.small },
  problem: { color: theme.yellow, textAlign: 'center', fontSize: size.small },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: '#1A123099', justifyContent: 'flex-end', paddingHorizontal: 16 },
  menu: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  items: { padding: 12, gap: 10 },
  title: { textAlign: 'center', fontSize: size.small, color: theme.sub },
  note: { textAlign: 'center', fontSize: size.small, color: theme.sub, marginTop: -4 },
});
