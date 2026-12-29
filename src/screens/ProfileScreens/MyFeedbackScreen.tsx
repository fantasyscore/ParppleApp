import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, ImageBackground, RefreshControl, StyleSheet, View } from 'react-native';
import FastImage from 'react-native-fast-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { AppSafeAreaView } from '../../common/AppSafeAreaView';
import BackHeader from '../../common/BackHeader';
import { TouchableOpacityView } from '../../common/TouchableOpacityView';
import { AppText, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, SIXTEEN, TWELVE, WHITE } from '../../common/AppText';
import FrameButton from '../../components/Onboarding/FrameButton';
import metrics from '../../assets/Metrics';
import { chatUnreadBg, helpAndSupportNewIcon } from '../../helper/ImageAssets';
import NavigationService from '../../navigation/NavigationService';
import { NAVIGATION_HELP_FEEDBACK_SCREEN } from '../../navigation/routes';
import { appOperation } from '../../appOperation';

/**
 * Settings → My Feedback: the feedback and safety reports this user sent (GET api/feedback, newest first) and where each
 * one stands. The team doesn't reply here, only the status changes, and there is no push for it: the list is loaded again
 * every time the screen comes into view (also right after sending a new one, which shows as "Submitted").
 */

const CREAM = '#F2EDE7';
const MUTED = '#A9A6A8';
const ACCENT = '#E6B7A8';
const SCREEN_COLOR = '#212123';

const PAGE_SIZE = 20;
/** Longer messages show the start only; a tap shows all of it */
const PREVIEW_LINES = 2;
const PREVIEW_CHARACTERS = 90;

const CATEGORY_LABELS: Record<string, string> = {
  child_safety: 'Child safety',
  safety: 'Safety',
  problem: 'Problem',
  feedback: 'Feedback',
  other: 'Other',
};

const STATUS_BADGES: Record<string, { label: string; color: string; background: string }> = {
  pending: { label: 'Submitted', color: '#C9C6C8', background: 'rgba(169, 166, 168, 0.16)' },
  reviewed: { label: 'In review', color: '#7DB2FF', background: 'rgba(77, 148, 255, 0.16)' },
  resolved: { label: 'Resolved', color: '#6FD39A', background: 'rgba(76, 195, 125, 0.16)' },
  dismissed: { label: 'Closed', color: '#C9C6C8', background: 'rgba(169, 166, 168, 0.16)' },
};

type FeedbackItem = {
  _id: string;
  category: string;
  message: string;
  email?: string | null;
  status: string;
  createdAt: string;
  reviewedAt?: string | null;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "26 Dec" this year, "26 Dec 2025" before it */
const formatDay = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {return '';}
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === new Date().getFullYear() ? day : `${day} ${date.getFullYear()}`;
};

const openSendFeedback = () => NavigationService.navigate(NAVIGATION_HELP_FEEDBACK_SCREEN);

/** One feedback: category and status, the message (tap for all of it), when it was sent / last updated */
const FeedbackRow = ({ item }: { item: FeedbackItem }) => {
  const [expanded, setExpanded] = useState(false);
  const message = String(item.message ?? '');
  const isLong = message.length > PREVIEW_CHARACTERS || message.split('\n').length > PREVIEW_LINES;
  const badge = STATUS_BADGES[item.status] ?? STATUS_BADGES.pending;
  const sent = formatDay(item.createdAt);
  const updated = formatDay(item.reviewedAt);

  return (
    <TouchableOpacityView onPress={isLong ? () => setExpanded((open) => !open) : undefined} disabled={!isLong}>
      <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.card}>
        <View style={styles.cardTop}>
          <AppText type={SIXTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} numberOfLines={1} style={styles.category}>
            {CATEGORY_LABELS[item.category] ?? CATEGORY_LABELS.other}
          </AppText>
          <View style={[styles.badge, { backgroundColor: badge.background }]}>
            <AppText type={TWELVE} weight={OUTFIT_MEDIUM} color={WHITE} style={{ color: badge.color }}>
              {badge.label}
            </AppText>
          </View>
        </View>
        <AppText
          type={FIFTEEN}
          weight={OUTFIT_REGULAR}
          color={WHITE}
          numberOfLines={expanded ? undefined : PREVIEW_LINES}
          style={styles.message}
        >
          {message}
        </AppText>
        {isLong ? (
          <AppText type={TWELVE} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.more}>
            {expanded ? 'Show less' : 'Read more'}
          </AppText>
        ) : null}
        <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.dates}>
          {sent ? `Sent ${sent}` : ''}
          {sent && updated ? '  ·  ' : ''}
          {updated ? `Updated ${updated}` : ''}
        </AppText>
      </ImageBackground>
    </TouchableOpacityView>
  );
};

const MyFeedbackScreen = () => {
  const insets = useSafeAreaInsets();
  // undefined: the first page hasn't arrived yet
  const [items, setItems] = useState<FeedbackItem[] | undefined>(undefined);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const pageRef = useRef(1);
  const busyRef = useRef(false);
  // A reload makes the answer of an older request (e.g. a page being loaded more) count for nothing
  const requestRef = useRef(0);

  const loadPage = useCallback(async (page: number) => {
    const request = ++requestRef.current;
    busyRef.current = true;
    try {
      const res: any = await appOperation.customer.myFeedbackAPI(page, PAGE_SIZE);
      if (request !== requestRef.current) {return;}
      const data = res?.data ?? {};
      if (!(res?.success || res?.statusCode === 200) || !Array.isArray(data?.docs)) {
        throw new Error(res?.message || "Couldn't load your feedback.");
      }
      const docs: FeedbackItem[] = data.docs;
      pageRef.current = page;
      setHasNextPage(!!data.hasNextPage);
      setItems((previous) => {
        if (page === 1 || !previous) {return docs;}
        // Something sent meanwhile moves every row along: a row seen on the last page is not shown twice
        const seen = new Set(previous.map((item) => item._id));
        return [...previous, ...docs.filter((item) => !seen.has(item._id))];
      });
      setLoadFailed(false);
    } catch (error: any) {
      if (request !== requestRef.current) {return;}
      console.warn('[MyFeedback] Loading failed:', error?.message ?? error);
      // The list on screen (if any) stays; only an empty screen shows the error
      setLoadFailed(true);
    } finally {
      if (request === requestRef.current) {
        busyRef.current = false;
        setLoadingMore(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Every time the screen comes into view: the newest status, and anything just sent
  useFocusEffect(
    useCallback(() => {
      loadPage(1);
    }, [loadPage])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadPage(1);
  }, [loadPage]);

  const onEndReached = useCallback(() => {
    if (!hasNextPage || busyRef.current || !items?.length) {return;}
    setLoadingMore(true);
    loadPage(pageRef.current + 1);
  }, [hasNextPage, items, loadPage]);

  const retry = useCallback(() => {
    setLoadFailed(false);
    setItems(undefined);
    loadPage(1);
  }, [loadPage]);

  const renderEmpty = () => (
    <View style={styles.center}>
      <View style={styles.emptyCircle}>
        <FastImage source={helpAndSupportNewIcon} resizeMode="contain" tintColor={ACCENT} style={styles.emptyIcon} />
      </View>
      <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.emptyText}>
        {loadFailed ? "Couldn't load your feedback." : "You haven't sent any feedback yet"}
      </AppText>
      <FrameButton
        label={loadFailed ? 'Try again' : 'Send feedback'}
        active
        onPress={loadFailed ? retry : openSendFeedback}
        style={styles.emptyButton}
      />
    </View>
  );

  return (
    <AppSafeAreaView color={SCREEN_COLOR}>
      <BackHeader title="My Feedback" />
      {items === undefined && !loadFailed ? (
        <View style={styles.center}>
          <ActivityIndicator color={ACCENT} />
        </View>
      ) : (
        <FlatList
          data={items ?? []}
          keyExtractor={(item, index) => String(item?._id ?? index)}
          renderItem={({ item }) => <FeedbackRow item={item} />}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.list, { paddingBottom: metrics.hp4 + insets.bottom }]}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ACCENT} colors={[ACCENT]} />}
          ListEmptyComponent={renderEmpty}
          ListFooterComponent={
            loadingMore ? <ActivityIndicator color={ACCENT} style={styles.footerLoader} /> : null
          }
        />
      )}
    </AppSafeAreaView>
  );
};

export default MyFeedbackScreen;

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp2,
    flexGrow: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: metrics.hp2,
    paddingBottom: metrics.hp10,
  },
  emptyCircle: {
    height: metrics.hp12,
    width: metrics.hp12,
    borderRadius: metrics.hp50,
    backgroundColor: '#35343A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIcon: {
    height: metrics.hp5,
    width: metrics.hp5,
  },
  emptyText: {
    color: ACCENT,
    textAlign: 'center',
    marginTop: metrics.hp3,
  },
  emptyButton: {
    alignSelf: 'stretch',
    marginTop: metrics.hp3,
  },
  // One feedback, on the same dark rounded box as an unread chat
  card: {
    paddingVertical: metrics.hp1_5,
    paddingHorizontal: metrics.hp2,
    marginBottom: metrics.hp1,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  category: {
    flex: 1,
    color: CREAM,
    marginRight: metrics.hp1,
  },
  badge: {
    paddingHorizontal: metrics.hp1_2,
    paddingVertical: metrics.hp0_3,
    borderRadius: metrics.hp50,
  },
  message: {
    marginTop: metrics.hp0_8,
    color: CREAM,
    lineHeight: 21,
  },
  more: {
    marginTop: metrics.hp0_5,
    color: ACCENT,
  },
  dates: {
    marginTop: metrics.hp1,
    color: MUTED,
  },
  footerLoader: {
    marginVertical: metrics.hp2,
  },
});
