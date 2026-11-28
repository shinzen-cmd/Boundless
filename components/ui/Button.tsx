import React from 'react';
import {
  Text,
  ActivityIndicator,
  View,
  StyleProp,
  ViewStyle,
  Pressable,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '../../constants/colors';

export interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
  className?: string;
  textClassName?: string;
  fullWidth?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  iconPosition = 'left',
  style,
  className = '',
  textClassName = '',
  fullWidth = false,
}) => {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (!disabled && !loading) {
      scale.value = withSpring(0.96, { damping: 12, stiffness: 200 });
    }
  };

  const handlePressOut = () => {
    if (!disabled && !loading) {
      scale.value = withSpring(1, { damping: 12, stiffness: 200 });
    }
  };

  const handlePress = () => {
    if (disabled || loading) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onPress) onPress();
  };

  // Size styles
  const sizeStyles = {
    sm: 'px-3.5 py-2 rounded-xl min-h-[36px]',
    md: 'px-5 py-3.5 rounded-2xl min-h-[48px]',
    lg: 'px-6 py-4 rounded-2xl min-h-[56px]',
  }[size];

  const textSizeStyles = {
    sm: 'text-xs font-bold tracking-wide',
    md: 'text-sm font-bold tracking-wider',
    lg: 'text-base font-extrabold tracking-wide',
  }[size];

  // Variant styles
  const variantContainerStyles = {
    primary: 'shadow-lg shadow-rose-950/40 border border-rose-400/30 overflow-hidden',
    secondary: 'bg-white/5 border border-white/10 active:bg-white/10',
    ghost: 'bg-transparent border border-transparent active:bg-white/5',
    danger: 'bg-rose-950/50 border border-rose-500/40 active:bg-rose-900/60 shadow-lg shadow-rose-950/30',
  }[variant];

  const variantTextStyles = {
    primary: 'text-white uppercase',
    secondary: 'text-[#D8D2D4]',
    ghost: 'text-rose-400',
    danger: 'text-rose-300 font-bold',
  }[variant];

  const isPrimary = variant === 'primary';

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled || loading}
      style={[animatedStyle, style]}
      className={`${fullWidth ? 'w-full' : ''} ${disabled ? 'opacity-40' : 'opacity-100'}`}
    >
      <View
        className={`flex-row items-center justify-center ${sizeStyles} ${variantContainerStyles} ${className}`}
      >
        {isPrimary && (
          <LinearGradient
            colors={[...Colors.gradients.romanticHero]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            className="absolute inset-0"
          />
        )}

        {loading ? (
          <ActivityIndicator
            size="small"
            color={variant === 'ghost' ? Colors.primary[500] : '#FFFFFF'}
          />
        ) : (
          <View className="flex-row items-center justify-center">
            {icon && iconPosition === 'left' && (
              <View className="mr-2">{icon}</View>
            )}
            <Text
              className={`${textSizeStyles} ${variantTextStyles} ${textClassName} text-center`}
            >
              {title}
            </Text>
            {icon && iconPosition === 'right' && (
              <View className="ml-2">{icon}</View>
            )}
          </View>
        )}
      </View>
    </AnimatedPressable>
  );
};

export default Button;
