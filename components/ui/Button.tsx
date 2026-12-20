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
import { THEME } from '../../constants/theme';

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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (onPress) onPress();
  };

  const sizeStyles = {
    sm: 'px-3.5 py-2 rounded-full min-h-[36px]',
    md: 'px-5 py-3.5 rounded-full min-h-[48px]',
    lg: 'px-6 py-4 rounded-full min-h-[54px]',
  }[size];

  const textSizeStyles = {
    sm: 'text-xs font-semibold tracking-wide',
    md: 'text-sm font-semibold tracking-wide',
    lg: 'text-base font-semibold tracking-wide',
  }[size];

  const variantContainerStyles = {
    primary: 'border border-[#9D3F51]/20 overflow-hidden',
    secondary: 'bg-[#F9EAEF] border border-[#DFC1CA] active:bg-[#F5E6EA]',
    ghost: 'bg-transparent border border-transparent active:bg-[#F9EAEF]',
    danger: 'bg-[#FCEBEE] border border-[#E8CDCD] active:bg-[#F9EAEF]',
  }[variant];

  const variantTextStyles = {
    primary: 'text-white',
    secondary: 'text-[#2A1C20]',
    ghost: 'text-[#BD5568]',
    danger: 'text-[#B83B4A]',
  }[variant];

  const isPrimary = variant === 'primary';

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled || loading}
      style={[animatedStyle, style]}
      className={`${fullWidth ? 'w-full' : ''} ${disabled ? 'opacity-45' : 'opacity-100'}`}
    >
      <View
        className={`flex-row items-center justify-center ${sizeStyles} ${variantContainerStyles} ${className}`}
      >
        {isPrimary && (
          <LinearGradient
            colors={[...THEME.gradients.velvet]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
            }}
          />
        )}

        {loading ? (
          <ActivityIndicator
            size="small"
            color={
              variant === 'primary'
                ? '#FFFFFF'
                : variant === 'danger'
                  ? THEME.colors.danger
                  : THEME.colors.brand
            }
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
