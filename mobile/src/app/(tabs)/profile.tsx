import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { requestDeletion } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { tokens as t } from '@/theme/tokens';
import { Banner } from '@/theme/ui';
import { ScreenHeader } from '@/components/ScreenHeader';
import { BrandHeader } from '@/components/BrandHeader';

export default function Profile() {
  const [email, setEmail] = useState<string>('');
  const [userId, setUserId] = useState<string>('');
  const [pushEnabled, setPushEnabled] = useState(true);
  const [logoutModal, setLogoutModal] = useState(false);
  const [deleteAccount, setDeleteAccount] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? '');
      setUserId(data.user?.id ?? '');
    });
  }, []);

  const confirmLogout = async () => {
    setLogoutModal(false);
    if (deleteAccount) {
      try {
        await requestDeletion(userId);
        setMessage({ tone: 'success', text: 'Zahtjev za brisanje naloga je poslan.' });
      } catch (e) {
        setMessage({ tone: 'danger', text: e instanceof Error ? e.message : 'Greška.' });
      }
    }
    await supabase.auth.signOut();
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Profil i postavke"
        subtitle="Upravljajte svojim podatcima i postavkama"
      />

      <ScrollView contentContainerStyle={styles.body}>
        <BrandHeader size="sm" subtitle="JKP Saobraćaj i komunikacije-Tuzla" />

        {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}

        {/* Kartica korisnika */}
        <View style={styles.card}>
          <View style={styles.userRow}>
            <View style={styles.avatar}>
              <Ionicons name="person-circle-outline" size={38} color={t.color.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{email ? email.split('@')[0] : 'Korisnik'}</Text>
              <Text style={styles.userSub}>{email || '...'}</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>Potvrđeno</Text>
              </View>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>LIČNI PODACI</Text>
        <View style={styles.card}>
          <View style={styles.rowItem}>
            <Ionicons name="mail-outline" size={20} color="#475569" />
            <Text style={styles.rowLabel}>{email || '...'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.rowItem}>
            <Ionicons name="radio-outline" size={20} color="#475569" />
            <Text style={styles.rowLabel}>Operater</Text>
            <Text style={styles.rowValue}>BH Telecom</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>POSTAVKE</Text>
        <View style={styles.card}>
          <View style={styles.rowItem}>
            <Ionicons name="notifications-outline" size={20} color="#475569" />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabelBold}>Push obavijesti</Text>
              <Text style={styles.rowHint}>Podsjetnici prije isteka parkinga</Text>
            </View>
            <Switch
              value={pushEnabled}
              onValueChange={setPushEnabled}
              trackColor={{ false: '#cbd5e1', true: t.color.accent }}
              thumbColor="#ffffff"
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.rowItem}>
            <Ionicons name="card-outline" size={20} color="#475569" />
            <Text style={styles.rowLabelBold}>Spašene kartice</Text>
            <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
          </View>
          <View style={styles.divider} />
          <View style={styles.rowItem}>
            <Ionicons name="information-circle-outline" size={20} color="#475569" />
            <Text style={styles.rowLabelBold}>O nama</Text>
            <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
          </View>
        </View>

        <Pressable style={styles.logoutBtn} onPress={() => { setDeleteAccount(false); setLogoutModal(true); }}>
          <Ionicons name="log-out-outline" size={20} color="#ffffff" />
          <Text style={styles.logoutText}>Odjava</Text>
        </Pressable>
      </ScrollView>

      {/* Modal za odjavu / brisanje naloga */}
      <Modal visible={logoutModal} transparent animationType="fade" onRequestClose={() => setLogoutModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Odjava</Text>
            <Text style={styles.modalSub}>Da li ste sigurni da se želite odjaviti?</Text>

            <View style={styles.modalActions}>
              <Pressable style={styles.btnYes} onPress={confirmLogout}>
                <Text style={styles.btnYesText}>Da</Text>
              </Pressable>
              <Pressable style={styles.btnNo} onPress={() => setLogoutModal(false)}>
                <Text style={styles.btnNoText}>Ne</Text>
              </Pressable>
            </View>

            <View style={styles.deleteRow}>
              <Ionicons name="warning-outline" size={22} color="#64748b" />
              <View style={{ flex: 1, marginHorizontal: 10 }}>
                <Text style={styles.rowLabelBold}>Izbrisati nalog</Text>
                <Text style={styles.rowHint}>Uključite da biste izbrisali nalog!</Text>
              </View>
              <Switch
                value={deleteAccount}
                onValueChange={setDeleteAccount}
                trackColor={{ false: '#cbd5e1', true: '#b42318' }}
                thumbColor="#ffffff"
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.color.surface },
  body: { padding: 16, paddingBottom: 32 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: t.color.border,
    marginBottom: 14,
  },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: t.color['surface-accent'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  userName: { fontSize: 17, fontWeight: '700', color: t.color.text },
  userSub: { fontSize: 13, color: t.color['text-muted'], marginTop: 2 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 6,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#166534' },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: '#64748b', marginBottom: 8, marginTop: 4 },
  rowItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  rowLabel: { flex: 1, fontSize: 15, color: t.color.text },
  rowLabelBold: { fontSize: 15, fontWeight: '600', color: t.color.text },
  rowHint: { fontSize: 12, color: '#64748b' },
  rowValue: { fontSize: 14, color: '#64748b', fontWeight: '500' },
  divider: { height: 1, backgroundColor: t.color.border, marginVertical: 4 },
  logoutBtn: {
    backgroundColor: '#b42318',
    borderRadius: 12,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  logoutText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 28, 48, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalBox: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center', color: t.color.text },
  modalSub: { fontSize: 14, textAlign: 'center', color: t.color['text-muted'], marginTop: 6, marginBottom: 18 },
  modalActions: { flexDirection: 'row', gap: 12, marginBottom: 18 },
  btnYes: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: t.color.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnYesText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
  btnNo: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: t.color['surface-accent'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnNoText: { color: t.color.accent, fontWeight: '700', fontSize: 15 },
  deleteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: t.color.border,
    paddingTop: 14,
  },
});