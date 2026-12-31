import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { StateView } from '@/components/housegains/transition';
import { Button, Card, Label } from '@/components/housegains/ui';
import { useAppearance } from '@/features/appearance';
import { ChoiceChip } from '@/features/housegains-screens/screen-elements';
import { weeklyCountCopy } from '@/features/weekly/copy';
import { useHouseGainsTranslation } from '@/localization/housegains';
import { previewCopy } from './copy';
import { previousMonthActivity, planTurns, type Participant } from './plan';
import type { XpLedgerEntry } from '@/features/household/types';

const ideas = ['plus', 'stickers', 'supporter', 'video'] as const;
const stickers = { flowers: '🌸', sun: '☀️', stars: '✨' } as const;

const example = [
  { id: 'jo', name: 'Jo' },
  { id: 'alex', name: 'Alex' },
];
// Read-only proposal. This view has no billing, ad, storage or household client.
type Activity = { ledger?: XpLedgerEntry[]; timeZone?: string };
export function HouseholdPreviews({
  members = [],
  ledger,
  timeZone,
}: { members?: Participant[] } & Activity) {
  const [open, setOpen] = useState(false);
  const { locale, t } = useHouseGainsTranslation();
  return open ? (
    <Card change={open} style={{ gap: 12 }}>
      <Label variant="heading">{previewCopy[locale].title}</Label>
      <Label variant="caption">{previewCopy[locale].notice}</Label>
      <Samples
        ledger={ledger}
        timeZone={timeZone}
        people={members.length > 1 ? members : example}
      />
      <Button
        variant="outline"
        title={t('housegains.screens.common.close')}
        testID="preview.close"
        onPress={() => setOpen(false)}
      />
    </Card>
  ) : (
    <Button
      variant="outline"
      title={previewCopy[locale].title}
      onPress={() => setOpen(true)}
      testID="preview.open"
    />
  );
}
function Samples({ people, ledger, timeZone }: { people: Participant[] } & Activity) {
  const { locale } = useHouseGainsTranslation();
  const { tokens } = useAppearance();
  const copy = previewCopy[locale];
  const [idea, choose] = useState<(typeof ideas)[number]>('plus');
  const [first, setFirst] = useState(people[0].id);
  const [away, setAway] = useState<number[]>([]);
  const [sticker, setSticker] = useState<keyof typeof stickers>('flowers');
  const [reward, setReward] = useState<'skipped' | 'earned'>();
  const month = useMemo(
    () => (ledger && timeZone ? previousMonthActivity(ledger, timeZone) : null),
    [ledger, timeZone],
  );
  const turns = planTurns(people, first, away);
  return (
    <StateView style={{ gap: 12 }} change={JSON.stringify([idea, first, away, sticker, reward])}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {ideas.map((id) => (
          <ChoiceChip
            key={id}
            testID={'preview.' + id}
            selected={id === idea}
            title={(id === idea ? '✓ ' : '') + copy[id]}
            onPress={() => choose(id)}
          />
        ))}
      </View>
      {idea === 'plus' && (
        <>
          <Label>{copy.plan}</Label>
          {people.map((person) => (
            <ChoiceChip
              key={person.id}
              title={(turns[0].scheduled.id === person.id ? '✓ ' : '') + person.name}
              testID={'preview.first.' + person.id}
              selected={turns[0].scheduled.id === person.id}
              onPress={() => {
                setFirst(person.id);
                setAway([]);
              }}
            />
          ))}
          {turns.map(({ owner, scheduled }, i) => (
            <View key={i} style={{ gap: 4 }}>
              <Label>
                {copy.week} {i + 1} · {owner.name}
              </Label>
              <ChoiceChip
                selected={away.includes(i)}
                title={(away.includes(i) ? '✓ ' : '') + copy.away + ' · ' + scheduled.name}
                testID={'preview.cover.' + i}
                onPress={() =>
                  setAway((previous) =>
                    previous.includes(i) ? previous.filter((week) => week !== i) : [...previous, i],
                  )
                }
              />
            </View>
          ))}
          <Label variant="caption">{copy.recap}</Label>
          <Label testID="preview.recap">
            {people
              .map(
                (person) =>
                  person.name + ' · ' + turns.filter((turn) => turn.owner.id === person.id).length,
              )
              .join(' / ')}
          </Label>
        </>
      )}
      {idea === 'plus' && month ? (
        <Card style={{ gap: 6 }}>
          <Label variant="heading">
            {new Intl.DateTimeFormat(locale, {
              year: 'numeric',
              month: 'long',
              timeZone: 'UTC',
            }).format(month.start)}
          </Label>
          <Label>
            {weeklyCountCopy(locale, 'sharedStepsOne', 'sharedStepsOther', month.steps)}
          </Label>
          <Label>
            {weeklyCountCopy(locale, 'contributorsOne', 'contributorsOther', month.contributors)}
          </Label>
        </Card>
      ) : null}
      {idea === 'stickers' && (
        <>
          <Label>{copy.style}</Label>
          {(['flowers', 'sun', 'stars'] as const).map((id) => (
            <ChoiceChip
              key={id}
              testID={'preview.' + id}
              title={(id === sticker ? '✓ ' : '') + stickers[id] + ' ' + copy[id]}
              selected={id === sticker}
              onPress={() => setSticker(id)}
            />
          ))}
          <Label variant="heading">
            {stickers[sticker]} {copy.done}
          </Label>
        </>
      )}
      {idea === 'supporter' && (
        <>
          <Label>{copy.thanks}</Label>
          <Card style={{ backgroundColor: tokens.primary }}>
            <Label variant="heading" style={{ color: tokens.onPrimary }}>
              ♥ Jo · {copy.done}
            </Label>
          </Card>
        </>
      )}
      {idea === 'video' && (
        <>
          <Label>{copy.adult}</Label>
          {reward === 'earned' ? (
            <Label variant="heading">🌠 {copy.done}</Label>
          ) : reward === 'skipped' ? (
            <Label>{copy.skipped}</Label>
          ) : (
            <>
              <Button
                variant="secondary"
                testID="preview.simulate"
                title={copy.simulate}
                onPress={() => setReward('earned')}
              />
              <Button
                variant="ghost"
                testID="preview.skip"
                title={copy.skip}
                onPress={() => setReward('skipped')}
              />
            </>
          )}
        </>
      )}
    </StateView>
  );
}
