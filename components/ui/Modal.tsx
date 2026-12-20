import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  Modal as RNModal,
  TouchableOpacity,
  PanResponder,
  Animated as RNAnimated,
  Dimensions,
  StyleSheet,
  StatusBar,
  Platform,
} from 'react-native';
import { X } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { THEME } from '../../constants/theme';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface ModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  maxHeight?: number | string;
  showCloseButton?: boolean;
}

export const Modal: React.FC<ModalProps> = ({
  visible,
  onClose,
  title,
  children,
  maxHeight = '82%',
  showCloseButton = true,
}) => {
  const panY = useRef(new RNAnimated.Value(SCREEN_HEIGHT)).current;

  useEffect(() => {
    if (visible) {
      RNAnimated.spring(panY, {
        toValue: 0,
        useNativeDriver: Platform.OS !== 'web',
        bounciness: 4,
        speed: 14,
      }).start();
    } else {
      panY.setValue(SCREEN_HEIGHT);
    }
  }, [visible, panY]);

  const handleClose = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    RNAnimated.timing(panY, {
      toValue: SCREEN_HEIGHT,
      duration: 220,
      useNativeDriver: Platform.OS !== 'web',
    }).start(() => onClose());
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => gestureState.dy > 5,
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dy > 0) {
          panY.setValue(gestureState.dy);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy > 80 || gestureState.vy > 0.8) {
          handleClose();
        } else {
          RNAnimated.spring(panY, {
            toValue: 0,
            useNativeDriver: Platform.OS !== 'web',
            bounciness: 4,
          }).start();
        }
      },
    })
  ).current;

  return (
    <RNModal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <StatusBar barStyle="dark-content" />

        <TouchableOpacity
          activeOpacity={1}
          onPress={handleClose}
          style={styles.backdropTouch}
        >
          <View style={styles.backdrop} />
        </TouchableOpacity>

        <RNAnimated.View
          style={[
            styles.sheetContainer,
            {
              transform: [{ translateY: panY }],
              maxHeight: maxHeight as any,
            },
          ]}
        >
          <View {...panResponder.panHandlers} style={styles.handleArea}>
            <View style={styles.handleBar} />
          </View>

          {(title || showCloseButton) && (
            <View style={styles.headerRow}>
              <Text style={styles.titleText}>{title || ''}</Text>
              {showCloseButton && (
                <TouchableOpacity
                  onPress={handleClose}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  style={styles.closeBtn}
                >
                  <X size={18} color={THEME.colors.ink} />
                </TouchableOpacity>
              )}
            </View>
          )}

          <View style={styles.contentContainer}>{children}</View>
        </RNAnimated.View>
      </View>
    </RNModal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdropTouch: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(42, 28, 32, 0.45)',
  },
  sheetContainer: {
    width: '100%',
    backgroundColor: THEME.colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: THEME.colors.borderStrong,
    paddingBottom: 34,
    ...THEME.shadow.elevated,
  },
  handleArea: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 12,
  },
  handleBar: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: THEME.colors.borderStrong,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingBottom: 12,
  },
  titleText: {
    fontFamily: THEME.fonts.serif,
    color: THEME.colors.ink,
    fontSize: 19,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentContainer: {
    paddingHorizontal: 22,
  },
});

export default Modal;
