import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const OFFICIAL_WEB_APP_URL =
  'https://ais-pre-bobl5oaxqdvdt4tac4igza-953952445980.us-east1.run.app';

interface NativeAuthBridge {
  openGoogleSignIn?: (authUrl: string) => void;
  consumePendingGoogleIdToken?: () => string;
}

export function getNativeAuthBridge(): NativeAuthBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { AuraRutaNative?: NativeAuthBridge }).AuraRutaNative;
}

export function hasNativeGoogleSignInBridge(): boolean {
  return typeof getNativeAuthBridge()?.openGoogleSignIn === 'function';
}

export function startNativeApkGoogleSignIn(): boolean {
  const bridge = getNativeAuthBridge();
  if (!bridge?.openGoogleSignIn) return false;
  bridge.openGoogleSignIn(`${OFFICIAL_WEB_APP_URL}/?apk_auth=1`);
  return true;
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithGoogleForApkRelay(): Promise<{ user: User; idToken: string | null }> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  return { user: result.user, idToken: credential?.idToken ?? null };
}

export async function signInWithGoogleIdToken(idToken: string): Promise<User> {
  const credential = GoogleAuthProvider.credential(idToken);
  const result = await signInWithCredential(auth, credential);
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName?.trim().slice(0, 60);
  if (cleanName) {
    await updateProfile(result.user, { displayName: cleanName }).catch(() => {});
  }
  await sendEmailVerification(result.user).catch(() => {});
  return result.user;
}

export async function resetPasswordWithEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) return;
  await sendEmailVerification(auth.currentUser);
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function isEmbeddedAndroidWebView(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const hasNativeBridge = 'AuraRutaNative' in window || 'AuraRutaTTS' in window;
  const isWv = /\bwv\b/i.test(ua) || (/Android/i.test(ua) && /Version\/\d+\.\d+/i.test(ua));
  return hasNativeBridge || isWv;
}

export function formatFirebaseAuthError(error: unknown): {
  code: string;
  message: string;
  isDomainOrWebView: boolean;
} {
  const code =
    error && typeof error === 'object' && 'code' in error && typeof (error as { code: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';

  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      isDomainOrWebView: true,
      message:
        'Google rechazó este dominio local en la app descargada. Puedes entrar con Correo y contraseña aquí mismo, o abrir AuraRuta en tu navegador para usar tu cuenta de Google.',
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      code,
      isDomainOrWebView: true,
      message:
        'La ventana de Google fue bloqueada por la app o el navegador. Prueba con Correo y contraseña aquí mismo o abre AuraRuta en Chrome.',
    };
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      isDomainOrWebView: false,
      message: 'Cerraste la ventana de Google antes de terminar. Puedes intentarlo de nuevo cuando quieras.',
    };
  }
  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      isDomainOrWebView: false,
      message:
        'El método de Correo y contraseña aún no está activado en Firebase Console (Authentication → Sign-in method → Email/Password).',
    };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return {
      code,
      isDomainOrWebView: false,
      message: 'Correo o contraseña incorrectos. Verifica tus datos o crea una cuenta nueva.',
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      code,
      isDomainOrWebView: false,
      message: 'Este correo ya tiene una cuenta. Cambia a "Iniciar sesión" o usa "¿Olvidaste tu contraseña?".',
    };
  }
  if (code === 'auth/weak-password') {
    return {
      code,
      isDomainOrWebView: false,
      message: 'La contraseña es muy corta. Usa al menos 6 caracteres.',
    };
  }
  if (code === 'auth/invalid-email') {
    return {
      code,
      isDomainOrWebView: false,
      message: 'Escribe un correo electrónico válido (ejemplo: nombre@correo.com).',
    };
  }
  if (code === 'auth/too-many-requests') {
    return {
      code,
      isDomainOrWebView: false,
      message: 'Demasiados intentos seguidos. Espera un momento y vuelve a intentar.',
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      code,
      isDomainOrWebView: false,
      message: 'Sin conexión a internet. Revisa tu red o continúa como invitado.',
    };
  }

  return {
    code,
    isDomainOrWebView: isEmbeddedAndroidWebView(),
    message: isEmbeddedAndroidWebView()
      ? 'Google bloqueó el inicio de sesión dentro del APK. Usa Correo y contraseña aquí mismo o abre AuraRuta en tu navegador para entrar con Google.'
      : 'No se pudo completar el inicio de sesión. Puedes intentar de nuevo, usar Correo y contraseña o entrar como invitado.',
  };
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
