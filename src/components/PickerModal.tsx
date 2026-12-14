// 选项很多时(同人摊位)用的底部选择框。
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { size, theme } from '../theme';
import { Icon, PixelBox, Txt } from './pixel';
import { useI18n } from '../state/lang';

export interface PickerOption {
  value: string;
  label: string;
  sub?: string;
}

export function PickerModal(props: { visible: boolean; title: string; options: PickerOption[]; value: string; onPick: (value: string) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  return (
    <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={props.onClose} accessibilityLabel={t.closePicker}>
        <Pressable style={{ maxHeight: '75%' }} onPress={() => {}}>
          <PixelBox color={theme.bg} unit={3} contentStyle={[styles.sheet, { paddingBottom: insets.bottom + 8 }]}>
            <View style={styles.head}>
              <Txt style={{ flex: 1, fontSize: size.large }}>{props.title}</Txt>
              <Pressable accessibilityRole="button" accessibilityLabel={t.closePicker} hitSlop={10} onPress={props.onClose}>
                <Icon name="close" size={26} />
              </Pressable>
            </View>
            <ScrollView>
              {props.options.map((o) => (
                <Pressable
                  key={o.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: o.value === props.value }}
                  onPress={() => props.onPick(o.value)}
                  style={[styles.row, o.value === props.value && { backgroundColor: theme.pink }]}
                >
                  <Txt>{o.label}</Txt>
                  {o.sub ? <Txt style={styles.sub} numberOfLines={2}>{o.sub}</Txt> : null}
                </Pressable>
              ))}
            </ScrollView>
          </PixelBox>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#2A1E4A99', justifyContent: 'flex-end' },
  sheet: { padding: 10, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 4 },
  row: { paddingVertical: 9, paddingHorizontal: 8, gap: 2, borderTopWidth: 2, borderTopColor: theme.sunken },
  sub: { color: theme.sub, fontSize: size.small },
});
