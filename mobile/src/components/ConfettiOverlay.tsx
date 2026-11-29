import React, { useState, forwardRef, useImperativeHandle, useCallback } from 'react';
import { StyleSheet, View, Animated, Dimensions, Easing } from 'react-native';
import { triggerSuccessHaptic } from '../lib/haptics';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const CONFETTI_COLORS = [
  '#10b981', // Emerald
  '#059669', // Deep Emerald
  '#84cc16', // Leaf Lime
  '#f59e0b', // Amber
  '#eab308', // Harvest Gold
  '#f97316', // Carrot Orange
  '#34d399', // Mint
];

export interface ConfettiOverlayHandle {
  trigger: () => void;
}

interface Particle {
  id: number;
  x: number;
  color: string;
  size: number;
  isCircle: boolean;
  animY: Animated.Value;
  animX: Animated.Value;
  animRotate: Animated.Value;
  animOpacity: Animated.Value;
}

export const ConfettiOverlay = forwardRef<ConfettiOverlayHandle, {}>((props, ref) => {
  const [particles, setParticles] = useState<Particle[]>([]);

  const trigger = useCallback(() => {
    triggerSuccessHaptic();

    const count = 42;
    const newParticles: Particle[] = [];

    for (let i = 0; i < count; i++) {
      const startX = SCREEN_WIDTH * 0.1 + Math.random() * (SCREEN_WIDTH * 0.8);
      const color = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      const size = 6 + Math.random() * 8;
      const isCircle = Math.random() > 0.5;

      newParticles.push({
        id: Date.now() + i,
        x: startX,
        color,
        size,
        isCircle,
        animY: new Animated.Value(-20),
        animX: new Animated.Value(0),
        animRotate: new Animated.Value(0),
        animOpacity: new Animated.Value(1),
      });
    }

    setParticles(newParticles);

    // Animate each particle
    newParticles.forEach((p) => {
      const duration = 1800 + Math.random() * 1000;
      const targetY = SCREEN_HEIGHT * 0.75 + Math.random() * (SCREEN_HEIGHT * 0.2);
      const driftX = (Math.random() - 0.5) * 120;
      const rotations = (Math.random() > 0.5 ? 1 : -1) * (2 + Math.random() * 4);

      Animated.parallel([
        Animated.timing(p.animY, {
          toValue: targetY,
          duration,
          easing: Easing.bezier(0.25, 0.1, 0.25, 1),
          useNativeDriver: true,
        }),
        Animated.timing(p.animX, {
          toValue: driftX,
          duration,
          easing: Easing.sin,
          useNativeDriver: true,
        }),
        Animated.timing(p.animRotate, {
          toValue: rotations,
          duration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(p.animOpacity, {
          toValue: 0,
          duration: duration * 0.4,
          delay: duration * 0.6,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]).start();
    });

    // Cleanup after all animations finish
    setTimeout(() => {
      setParticles([]);
    }, 3000);
  }, []);

  useImperativeHandle(ref, () => ({
    trigger,
  }));

  if (particles.length === 0) {
    return null;
  }

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {particles.map((p) => {
        const spin = p.animRotate.interpolate({
          inputRange: [-6, 6],
          outputRange: ['-2160deg', '2160deg'],
        });

        return (
          <Animated.View
            key={p.id}
            style={[
              styles.particle,
              {
                left: p.x,
                width: p.size,
                height: p.isCircle ? p.size : p.size * 1.6,
                borderRadius: p.isCircle ? p.size / 2 : 2,
                backgroundColor: p.color,
                opacity: p.animOpacity,
                transform: [
                  { translateY: p.animY },
                  { translateX: p.animX },
                  { rotate: spin },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  particle: {
    position: 'absolute',
    top: 0,
    zIndex: 9999,
  },
});
