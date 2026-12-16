// 场外入场示意图:各票种在哪里排队 / 受理。位置与原网页的示意图一致,不按比例;文字用原生 Text 叠加。
import { ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { type Ticket, ticketArea } from '../lib/route';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';
import { Txt } from './pixel';
import { LinkButton } from './ui';

const AREAS = [
  { key: 'east', x: 12, y: 158, w: 212, h: 66 },
  { key: 'west', x: 314, y: 104, w: 196, h: 66 },
  { key: 'park', x: 300, y: 210, w: 224, h: 66 },
  { key: 'tft', x: 518, y: 104, w: 116, h: 84 },
] as const;

export function ArrivalMap({ ticket }: { ticket: Ticket }) {
  const { t } = useI18n();
  const words = t.tour.arrival;
  const chosen = ticketArea[ticket];
  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal nestedScrollEnabled style={styles.scroll}>
        <View style={{ width: 646, height: 310 }}>
          <Svg width={640} height={282} viewBox="0 0 640 282">
            <Path d="M100 56H305V98H100Z M100 56H66L39 126H83Z" stroke={theme.ink} strokeWidth={2} fill={theme.card} />
            <Path d="M360 38H475V100H360Z M421 4H475V38H421Z" stroke={theme.ink} strokeWidth={2} fill={theme.card} />
            <Path d="M310 84L360 96 M104 158L60 130 M411 210V170 M413 104V100" fill="none" stroke={theme.sub} strokeWidth={3} strokeDasharray="7 5" />
          </Svg>
          <Txt style={[styles.text, { left: 104, top: 66, width: 198 }]}>{words.eastHalls}</Txt>
          <Txt style={[styles.text, { left: 30, top: 102, width: 66 }]}>{words.east78}</Txt>
          <Txt style={[styles.text, { left: 362, top: 58, width: 112 }]}>{words.westHalls}</Txt>
          <Txt style={[styles.text, { left: 421, top: 12, width: 54 }]}>{words.southHalls}</Txt>
          {AREAS.map((a) => (
            <View key={a.key} style={[styles.area, { left: a.x, top: a.y, width: a.w, minHeight: a.h }, a.key === chosen && styles.chosen]}>
              <Txt style={styles.name}>{words.areas[a.key][0]}</Txt>
              <Txt style={styles.sub}>{words.areas[a.key][1]}</Txt>
            </View>
          ))}
          <Txt style={[styles.text, styles.station, { left: 40, top: 252, width: 250 }]}>{words.stationKokusai}</Txt>
          <Txt style={[styles.text, styles.station, { left: 528, top: 200, width: 116 }]}>{words.stationBigSight}</Txt>
        </View>
      </ScrollView>
      <Txt style={styles.note}>{words.note}</Txt>
      <View style={{ flexDirection: 'row' }}>
        <LinkButton label={words.link} url="https://www.comiket.co.jp/info-a/C109/C109CtlgNotes.pdf#page=18" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { borderWidth: 2, borderColor: theme.ink, backgroundColor: theme.bg },
  text: { position: 'absolute', textAlign: 'center', fontSize: 12, color: theme.ink },
  station: { color: theme.west },
  area: { position: 'absolute', padding: 4, gap: 2, justifyContent: 'center', backgroundColor: theme.sunken, borderWidth: 2, borderColor: theme.ink },
  chosen: { backgroundColor: theme.pink },
  name: { textAlign: 'center', fontSize: size.small },
  sub: { textAlign: 'center', fontSize: 12, color: theme.ink },
  note: { color: theme.sub, fontSize: size.small, lineHeight: 20 },
});
