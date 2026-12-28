import { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { requestDeletion } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { tokens as t } from '@/theme/tokens';
import { Banner, Button, Card, T } from '@/theme/ui';
import { BrandHeader } from '@/components/BrandHeader';
// unutar return(...) na vrhu profila:
<BrandHeader size="sm" subtitle="Profil korisnika" />

export default function Profile() {
  const [email, setEmail] = useState<string>('');
  const [userId, setUserId] = useState<string>('');
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? '');
      setUserId(data.user?.id ?? '');
    });
  }, []);

  const askDeletion = () => {
    Alert.alert(
      'Zatražiti brisanje podataka?',
      'Tvoj nalog i lični podaci će biti uklonjeni. Računi o plaćenim sesijama se zadržavaju bez veze s tobom.',
      [
        { text: 'Odustani', style: 'cancel' },
        {
          text: 'Zatraži brisanje',
          style: 'destructive',
          onPress: async () => {
            try {
              await requestDeletion(userId);
              setMessage({ tone: 'success', text: 'Zahtjev je poslan. Javit ćemo ti kad bude obrađen.' });
            } catch (e) {
              setMessage({ tone: 'danger', text: e instanceof Error ? e.message : 'Greška.' });
            }
          },
        },
      ],
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.color.surface }}
      contentContainerStyle={{ padding: t.space[4] }}
    >
      <Banner tone="warning">
        Probni način: plaćanje je simulirano. Ništa se ne naplaćuje i ne šalje se nikome.
      </Banner>

      <Card>
        <T v="sm" color={t.color['text-muted']}>
          Prijavljen kao
        </T>
        <T v="lg">{email || '...'}</T>
      </Card>

      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}

      <Button title="Odjavi se" variant="secondary" onPress={() => supabase.auth.signOut()} />
      <View style={{ height: t.space[6] }} />
      <Button title="Zatraži brisanje podataka" variant="ghost" onPress={askDeletion} />
    </ScrollView>
  );
}
