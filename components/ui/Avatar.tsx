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
import { Colors } from '../../constants/colors';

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
  // Dimension definitions
  const sizeConfig = {
    sm: {
      container: 'w-8 h-8 rounded-full',
      text: 'text-xs font-bold',
      dot: 'w-2.5 h-2.5 -bottom-0.5 -right-0.5 border',
    },
    md: {
      container: 'w-11 h-11 rounded-full',
      text: 'text-sm font-bold',
      dot: 'w-3 h-3 bottom-0 right-0 border-2',
    },
    lg: {
      container: 'w-14 h-14 rounded-full',
      text: 'text-lg font-extrabold',
      dot: 'w-3.5 h-3.5 bottom-0 right-0 border-2',
    },
    xl: {
      container: 'w-20 h-20 rounded-full',
      text: 'text-2xl font-black',
      dot: 'w-4 h-4 bottom-0.5 right-0.5 border-2',
    },
  }[size];

  const getInitials = (str?: string): string => {
    if (!str || !str.trim()) return 'B';
    const parts = str.trim().split(' ');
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
      {/* Avatar Image or Gradient Initials */}
      <View
        className={`w-full h-full overflow-hidden rounded-full border border-rose-500/30 bg-white items-center justify-center`}
      >
        {uri ? (
          <Image
            source={{ uri }}
            className="w-full h-full"
            resizeMode="cover"
          />
        ) : (
          <LinearGradient
            colors={['#881337', '#BE123C', '#4C0519']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            className="w-full h-full items-center justify-center"
          >
            <Text className={`text-[#1A1A1A] ${sizeConfig.text}`}>
              {getInitials(name)}
            </Text>
          </LinearGradient>
        )}
      </View>

      {/* Online Status Dot */}
      {showOnline && (
        <View
          className={`absolute rounded-full border-[#FAFAFA] ${sizeConfig.dot} ${
            isOnline ? 'bg-emerald-500' : 'bg-stone-500'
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
