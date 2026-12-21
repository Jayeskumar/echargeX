import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage } from 'zustand/middleware';

/** Shared zustand persistence backend (AsyncStorage). Keys are namespaced "ecx.*". */
export const zustandStorage = createJSONStorage(() => AsyncStorage);
