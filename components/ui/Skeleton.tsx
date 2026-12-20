import React, { useEffect } from 'react';
import { View, StyleProp, ViewStyle, DimensionValue } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { THEME } from '../../constants/theme';

export interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  circle?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

export const Skeleton: React.FC<SkeletonProps> & {
  Text: typeof SkeletonText;
  Avatar: typeof SkeletonAvatar;
  Card: typeof SkeletonCard;
  List: typeof SkeletonList;
} = ({
  width = '100%',
  height = 20,
  borderRadius = 12,
  circle = false,
  className = '',
  style,
}) => {
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.9, { duration: 800, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.45, { duration: 800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const effectiveRadius = circle ? 9999 : borderRadius;
  const effectiveHeight = circle && typeof width === 'number' ? width : height;

  return (
    <Animated.View
      style={[
        {
          width,
          height: effectiveHeight,
          borderRadius: effectiveRadius,
          backgroundColor: THEME.colors.surfaceMuted,
        },
        animatedStyle,
        style,
      ]}
      className={`overflow-hidden border border-[#EED9DF] ${className}`}
    />
  );
};

function SkeletonText({
  lines = 2,
  lineHeight = 14,
  spacing = 8,
  lastLineWidth = '65%',
  className = '',
}: {
  lines?: number;
  lineHeight?: number;
  spacing?: number;
  lastLineWidth?: DimensionValue;
  className?: string;
}) {
  return (
    <View className={`w-full ${className}`}>
      {Array.from({ length: lines }).map((_, index) => (
        <View key={index} style={{ marginBottom: index === lines - 1 ? 0 : spacing }}>
          <Skeleton
            height={lineHeight}
            width={index === lines - 1 ? lastLineWidth : '100%'}
            borderRadius={6}
          />
        </View>
      ))}
    </View>
  );
}

function SkeletonAvatar({
  size = 44,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return <Skeleton width={size} height={size} circle className={className} />;
}

function SkeletonCard({
  className = '',
}: {
  className?: string;
}) {
  return (
    <View
      className={`w-full p-4 rounded-[18px] bg-white border border-[#EED9DF] mb-3 ${className}`}
    >
      <View className="flex-row items-center mb-3">
        <SkeletonAvatar size={40} className="mr-3" />
        <View className="flex-1">
          <Skeleton height={14} width="50%" borderRadius={4} className="mb-1.5" />
          <Skeleton height={10} width="30%" borderRadius={4} />
        </View>
      </View>
      <SkeletonText lines={2} lineHeight={12} spacing={6} className="mt-1" />
    </View>
  );
}

function SkeletonList({
  count = 3,
  className = '',
}: {
  count?: number;
  className?: string;
}) {
  return (
    <View className={`w-full ${className}`}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </View>
  );
}

Skeleton.Text = SkeletonText;
Skeleton.Avatar = SkeletonAvatar;
Skeleton.Card = SkeletonCard;
Skeleton.List = SkeletonList;

export default Skeleton;
