import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Animated } from 'react-native';
import { Clock, Sparkles, ChevronRight } from 'lucide-react-native';
import { triggerLightHaptic } from '../lib/haptics';

interface CountdownTime {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isOrderClosed: boolean;
}

function calculateHarvestCountdown(): CountdownTime {
  const now = new Date();

  // Find next Sunday 04:00 AM IST
  const nextSunday = new Date(now);
  const currentDay = now.getDay(); // 0 is Sunday
  const daysUntilSunday = currentDay === 0 ? 7 : (7 - currentDay);
  
  nextSunday.setDate(now.getDate() + daysUntilSunday);
  nextSunday.setHours(4, 0, 0, 0);

  // Cutoff is Saturday 20:00 (8:00 PM) before that Sunday
  const cutoff = new Date(nextSunday);
  cutoff.setDate(nextSunday.getDate() - 1);
  cutoff.setHours(20, 0, 0, 0);

  const diffMs = cutoff.getTime() - now.getTime();
  const isOrderClosed = diffMs <= 0;

  if (isOrderClosed) {
    // Show time until delivery harvest starts
    const harvestDiff = Math.max(0, nextSunday.getTime() - now.getTime());
    const seconds = Math.floor((harvestDiff / 1000) % 60);
    const minutes = Math.floor((harvestDiff / (1000 * 60)) % 60);
    const hours = Math.floor((harvestDiff / (1000 * 60 * 60)) % 24);
    const days = Math.floor(harvestDiff / (1000 * 60 * 60 * 24));
    return { days, hours, minutes, seconds, isOrderClosed: true };
  }

  const seconds = Math.floor((diffMs / 1000) % 60);
  const minutes = Math.floor((diffMs / (1000 * 60)) % 60);
  const hours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  return { days, hours, minutes, seconds, isOrderClosed: false };
}

interface HarvestCountdownBannerProps {
  onPress?: () => void;
}

export function HarvestCountdownBanner({ onPress }: HarvestCountdownBannerProps) {
  const [time, setTime] = useState<CountdownTime>(calculateHarvestCountdown);
  const pulseAnim = useState(() => new Animated.Value(1))[0];

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(calculateHarvestCountdown());
    }, 1000);

    // Pulse animation for the green live dot
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.4,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();

    return () => clearInterval(timer);
  }, [pulseAnim]);

  const pad = (n: number) => String(n).padStart(2, '0');

  const handlePress = () => {
    triggerLightHaptic();
    if (onPress) {
      onPress();
    }
  };

  return (
    <TouchableOpacity
      activeOpacity={0.92}
      onPress={handlePress}
      style={styles.container}
    >
      <View style={styles.topRow}>
        <View style={styles.badgeRow}>
          <View style={styles.liveIndicatorWrap}>
            <Animated.View
              style={[
                styles.livePulseDot,
                { transform: [{ scale: pulseAnim }] },
              ]}
            />
            <View style={styles.liveCoreDot} />
          </View>
          <Text style={styles.badgeText}>SUNDAY HARVEST RITUAL</Text>
        </View>

        <View style={styles.tagWrap}>
          <Sparkles size={12} color="#34d399" />
          <Text style={styles.tagText}>
            {time.isOrderClosed ? 'Harvesting Now' : 'Orders Open'}
          </Text>
        </View>
      </View>

      <View style={styles.mainContent}>
        <View style={styles.titleWrap}>
          <Text style={styles.title}>
            {time.isOrderClosed
              ? 'Sunday Morning Harvest in Progress'
              : 'Next Sunday Doorstep Delivery'}
          </Text>
          <Text style={styles.subtitle}>
            {time.isOrderClosed
              ? 'Harvesting at Chevella farms • Dispatches Sunday 8 AM'
              : 'Harvested Sunday 4 AM • Locks Saturday 8:00 PM'}
          </Text>
        </View>

        {onPress && (
          <View style={styles.actionArrow}>
            <ChevronRight size={18} color="#94a3b8" />
          </View>
        )}
      </View>

      {/* Countdown Timer Boxes */}
      <View style={styles.counterRow}>
        <View style={styles.unitBox}>
          <Text style={styles.unitNumber}>{pad(time.days)}</Text>
          <Text style={styles.unitLabel}>DAYS</Text>
        </View>
        <Text style={styles.colon}>:</Text>
        <View style={styles.unitBox}>
          <Text style={styles.unitNumber}>{pad(time.hours)}</Text>
          <Text style={styles.unitLabel}>HRS</Text>
        </View>
        <Text style={styles.colon}>:</Text>
        <View style={styles.unitBox}>
          <Text style={styles.unitNumber}>{pad(time.minutes)}</Text>
          <Text style={styles.unitLabel}>MINS</Text>
        </View>
        <Text style={styles.colon}>:</Text>
        <View style={styles.unitBox}>
          <Text style={[styles.unitNumber, styles.secondsHighlight]}>{pad(time.seconds)}</Text>
          <Text style={styles.unitLabel}>SECS</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginVertical: 10,
    backgroundColor: '#022c22',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.25)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveIndicatorWrap: {
    width: 14,
    height: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  livePulseDot: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(52, 211, 153, 0.4)',
  },
  liveCoreDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34d399',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#6ee7b7',
    letterSpacing: 0.8,
  },
  tagWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(6, 78, 59, 0.8)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.3)',
  },
  tagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#a7f3d0',
  },
  mainContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '500',
    color: '#94a3b8',
    marginTop: 2,
  },
  actionArrow: {
    marginLeft: 8,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  unitBox: {
    alignItems: 'center',
    minWidth: 42,
  },
  unitNumber: {
    fontSize: 18,
    fontWeight: '900',
    color: '#ffffff',
    fontVariant: ['tabular-nums'],
  },
  secondsHighlight: {
    color: '#34d399',
  },
  unitLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#6ee7b7',
    letterSpacing: 0.5,
    marginTop: 1,
  },
  colon: {
    fontSize: 16,
    fontWeight: '900',
    color: 'rgba(52, 211, 153, 0.5)',
    marginHorizontal: 6,
    paddingBottom: 8,
  },
});
