import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { THEME } from '../../constants/theme';

export interface AvatarProps {
  uri?: string | null;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showOnline?: boolean;
  isOnline?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}

export const Avatar: React.FC<AvatarProps> = ({
  uri,
  name,
  size = 'md',
  showOnline = false,
  isOnline = true,
  className = '',
  style,
  onPress,
}) => {
  const sizeConfig = {
    sm: {
      container: 'w-8 h-8 rounded-full',
      text: 'text-xs font-semibold',
      dot: 'w-2.5 h-2.5 -bottom-0.5 -right-0.5 border',
    },
    md: {
      container: 'w-11 h-11 rounded-full',
      text: 'text-sm font-semibold',
      dot: 'w-3 h-3 bottom-0 right-0 border-2',
    },
    lg: {
      container: 'w-14 h-14 rounded-full',
      text: 'text-lg font-semibold',
      dot: 'w-3.5 h-3.5 bottom-0 right-0 border-2',
    },
    xl: {
      container: 'w-20 h-20 rounded-full',
      text: 'text-2xl font-semibold',
      dot: 'w-4 h-4 bottom-0.5 right-0.5 border-2',
    },
  }[size];

  const getInitials = (str?: string): string => {
    if (!str || !str.trim()) return 'B';
    const parts = str.trim().split(/\s+/);
    if (parts.length === 1) {
      return parts[0].substring(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const Content = (
    <View
      style={style}
      className={`relative justify-center items-center ${sizeConfig.container} ${className}`}
    >
      <View
        className="w-full h-full overflow-hidden rounded-full border border-[#EED9DF] bg-[#F9EAEF] items-center justify-center"
      >
        {uri ? (
          <Image
            source={{ uri }}
            className="w-full h-full"
            resizeMode="cover"
          />
        ) : (
          <LinearGradient
            colors={[...THEME.gradients.velvet]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            className="w-full h-full items-center justify-center"
          >
            <Text
              className={`text-white ${sizeConfig.text}`}
              style={{ fontFamily: THEME.fonts.serif }}
            >
              {getInitials(name)}
            </Text>
          </LinearGradient>
        )}
      </View>

      {showOnline && (
        <View
          className={`absolute rounded-full border-[#FDF8F8] ${sizeConfig.dot} ${
            isOnline ? 'bg-[#3B8462]' : 'bg-[#A69096]'
          }`}
        />
      )}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onPress}
        className="self-center"
      >
        {Content}
      </TouchableOpacity>
    );
  }

  return Content;
};

export default Avatar;
