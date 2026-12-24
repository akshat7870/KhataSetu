import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';

interface LoadingScreenProps {
  message?: string;
}

export function LoadingScreen({ message = 'Securing your workspace...' }: LoadingScreenProps) {
  const pulseValue = useRef(new Animated.Value(0)).current;
  const shimmerValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseValue, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseValue, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const shimmerAnimation = Animated.loop(
      Animated.timing(shimmerValue, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      })
    );

    pulseAnimation.start();
    shimmerAnimation.start();

    return () => {
      pulseAnimation.stop();
      shimmerAnimation.stop();
    };
  }, [pulseValue, shimmerValue]);

  const haloScale = pulseValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.18],
  });

  const haloOpacity = pulseValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 0.08],
  });

  const progressTranslateX = shimmerValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-96, 192],
  });

  return (
    <View style={styles.container}>
      <View style={styles.glowTopLeft} />
      <View style={styles.glowBottomRight} />

      <View style={styles.content}>
        <View style={styles.logoWrapper}>
          <Animated.View
            style={[
              styles.pulseHalo,
              { transform: [{ scale: haloScale }], opacity: haloOpacity },
            ]}
          />
          <View style={styles.logoCard}>
            <Image
              source={require('../../assets/icon.png')}
              style={styles.logoImage}
              accessibilityLabel="Khata Setu logo"
            />
          </View>
        </View>

        <Text style={styles.brandTitle}>Khata Setu</Text>
        <Text style={styles.brandSubtitle}>BILLING  •  INVENTORY  •  GST</Text>

        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressBar,
              { transform: [{ translateX: progressTranslateX }] },
            ]}
          />
        </View>

        <Text style={styles.statusText}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F0D2E',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  glowTopLeft: {
    position: 'absolute',
    top: -100,
    left: -90,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(99, 102, 241, 0.24)',
  },
  glowBottomRight: {
    position: 'absolute',
    bottom: -110,
    right: -90,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  logoWrapper: {
    width: 108,
    height: 108,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  pulseHalo: {
    position: 'absolute',
    width: 104,
    height: 104,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: '#818CF8',
  },
  logoCard: {
    width: 82,
    height: 82,
    borderRadius: 22,
    padding: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  logoImage: {
    width: '100%',
    height: '100%',
    borderRadius: 18,
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  brandSubtitle: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: 'rgba(199, 210, 254, 0.85)',
  },
  progressTrack: {
    marginTop: 32,
    width: 192,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
  },
  progressBar: {
    width: 96,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#34D399',
  },
  statusText: {
    marginTop: 12,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(226, 232, 240, 0.85)',
  },
});
