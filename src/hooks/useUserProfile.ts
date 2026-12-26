import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { VehicleMode } from '../types/auraruta';

export interface UserProfileData {
  ownerId: string;
  displayName: string;
  photoURL: string | null;
  bio: string | null;
  isPublic: boolean;
  hideLocation: boolean;
  tripsCount: number;
  placesCount: number;
  totalDistanceMeters: number;
  updatedAtMs: number;
}

export interface VisitedPlaceData {
  id: string;
  ownerId: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  vehicleMode: VehicleMode;
  visitedAtMs: number;
}

export type RemoteProfileResult =
  | { state: 'ok'; profile: UserProfileData; places: VisitedPlaceData[] }
  | { state: 'private' }
  | { state: 'not_found' }
  | { state: 'error' };

function toMillis(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function makePlaceId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `plc_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function sanitizePhotoUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim().slice(0, 500);
  if (trimmed.startsWith('https://')) return trimmed;
  return null;
}

function mapProfileDoc(id: string, d: Record<string, unknown>): UserProfileData {
  return {
    ownerId: String(d.ownerId ?? id),
    displayName: String(d.displayName ?? 'Conductor'),
    photoURL: typeof d.photoURL === 'string' && d.photoURL.startsWith('https://') ? d.photoURL : null,
    bio: typeof d.bio === 'string' ? d.bio : null,
    isPublic: Boolean(d.isPublic),
    hideLocation: Boolean(d.hideLocation),
    tripsCount: typeof d.tripsCount === 'number' && Number.isFinite(d.tripsCount) ? Math.max(0, Math.round(d.tripsCount)) : 0,
    placesCount: typeof d.placesCount === 'number' && Number.isFinite(d.placesCount) ? Math.max(0, Math.round(d.placesCount)) : 0,
    totalDistanceMeters: typeof d.totalDistanceMeters === 'number' && Number.isFinite(d.totalDistanceMeters) ? Math.max(0, d.totalDistanceMeters) : 0,
    updatedAtMs: toMillis(d.updatedAt),
  };
}

function mapPlaceDoc(id: string, d: Record<string, unknown>): VisitedPlaceData {
  return {
    id,
    ownerId: String(d.ownerId ?? ''),
    label: String(d.label ?? 'Lugar'),
    address: String(d.address ?? ''),
    lat: typeof d.lat === 'number' ? d.lat : 0,
    lng: typeof d.lng === 'number' ? d.lng : 0,
    distanceMeters: typeof d.distanceMeters === 'number' ? Math.max(0, d.distanceMeters) : 0,
    vehicleMode: (d.vehicleMode as VehicleMode) || 'auto',
    visitedAtMs: toMillis(d.visitedAt),
  };
}

export function useUserProfile(user: User | null, authReady: boolean) {
  const [myProfile, setMyProfile] = useState<UserProfileData | null>(null);
  const [myPlaces, setMyPlaces] = useState<VisitedPlaceData[]>([]);
  const [profileLoading, setProfileLoading] = useState(false);

  const uid = user?.uid ?? null;

  // Ensure owner profile doc exists (private by default) & subscribe live when signed in
  useEffect(() => {
    if (!authReady || !uid || !user) {
      setMyProfile(null);
      setMyPlaces([]);
      setProfileLoading(false);
      return;
    }

    setProfileLoading(true);
    const profileRef = doc(db, 'profiles', uid);
    const profilePath = `profiles/${uid}`;

    const unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          setMyProfile(mapProfileDoc(snap.id, snap.data() as Record<string, unknown>));
          setProfileLoading(false);
        } else if (user.emailVerified) {
          const initialName = (user.displayName?.trim() || 'Conductor').slice(0, 60);
          const initialPhoto = sanitizePhotoUrl(user.photoURL);
          void setDoc(profileRef, {
            ownerId: uid,
            displayName: initialName,
            photoURL: initialPhoto,
            bio: null,
            isPublic: false,
            hideLocation: false,
            tripsCount: 0,
            placesCount: 0,
            totalDistanceMeters: 0,
            updatedAt: serverTimestamp(),
          }).catch((err) => {
            setProfileLoading(false);
            handleFirestoreError(err, OperationType.CREATE, profilePath);
          });
        } else {
          setMyProfile({
            ownerId: uid,
            displayName: (user.displayName?.trim() || 'Conductor').slice(0, 60),
            photoURL: sanitizePhotoUrl(user.photoURL),
            bio: null,
            isPublic: false,
            hideLocation: false,
            tripsCount: 0,
            placesCount: 0,
            totalDistanceMeters: 0,
            updatedAtMs: Date.now(),
          });
          setProfileLoading(false);
        }
      },
      (err) => {
        setProfileLoading(false);
        handleFirestoreError(err, OperationType.GET, profilePath);
      }
    );

    const placesPath = `profiles/${uid}/visitedPlaces`;
    const placesQ = query(collection(db, placesPath), limit(100));
    const unsubPlaces = onSnapshot(
      placesQ,
      (snap) => {
        const list: VisitedPlaceData[] = [];
        snap.forEach((docSnap) => {
          list.push(mapPlaceDoc(docSnap.id, docSnap.data() as Record<string, unknown>));
        });
        list.sort((a, b) => b.visitedAtMs - a.visitedAtMs);
        setMyPlaces(list);
      },
      (err) => {
        console.error('Could not load visited places:', err);
      }
    );

    return () => {
      unsubProfile();
      unsubPlaces();
    };
  }, [authReady, uid, user]);

  const updateMyProfile = useCallback(
    async (patch: { displayName?: string; bio?: string | null; isPublic?: boolean; hideLocation?: boolean }) => {
      if (!user || !uid || !myProfile) return;
      const nextName = (patch.displayName ?? myProfile.displayName).trim().slice(0, 60) || 'Conductor';
      const rawBio = patch.bio !== undefined ? patch.bio : myProfile.bio;
      const nextBio = rawBio && rawBio.trim() ? rawBio.trim().slice(0, 160) : null;
      const nextIsPublic = patch.isPublic !== undefined ? patch.isPublic : myProfile.isPublic;
      const nextHideLocation = patch.hideLocation !== undefined ? patch.hideLocation : myProfile.hideLocation;
      const profileRef = doc(db, 'profiles', uid);
      try {
        await updateDoc(profileRef, {
          ownerId: uid,
          displayName: nextName,
          photoURL: sanitizePhotoUrl(user.photoURL) ?? myProfile.photoURL,
          bio: nextBio,
          isPublic: nextIsPublic,
          hideLocation: nextHideLocation,
          tripsCount: Math.max(0, Math.min(100000, Math.round(myProfile.tripsCount))),
          placesCount: Math.max(0, Math.min(100000, Math.round(myPlaces.length))),
          totalDistanceMeters: Math.max(0, Math.min(500000000, myProfile.totalDistanceMeters)),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
      }
    },
    [user, uid, myProfile, myPlaces.length]
  );

  const recordVisitedPlace = useCallback(
    async (input: {
      label: string;
      address: string;
      lat: number;
      lng: number;
      distanceMeters: number;
      vehicleMode: VehicleMode;
    }) => {
      if (!user || !uid || !user.emailVerified) return;
      const cleanLabel = input.label.trim().slice(0, 140) || 'Lugar visitado';
      const cleanAddress = input.address.trim().slice(0, 200) || cleanLabel;
      const safeDist = Math.max(0, Math.min(5000000, input.distanceMeters));
      const profileRef = doc(db, 'profiles', uid);

      try {
        const snap = await getDoc(profileRef);
        const existing = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
        const baseName = existing ? String(existing.displayName ?? user.displayName ?? 'Conductor').slice(0, 60) : (user.displayName?.trim() || 'Conductor').slice(0, 60);
        const basePhoto = existing && typeof existing.photoURL === 'string' && existing.photoURL.startsWith('https://') ? existing.photoURL : sanitizePhotoUrl(user.photoURL);
        const baseBio = existing && typeof existing.bio === 'string' ? existing.bio.slice(0, 160) : null;
        const basePublic = existing ? Boolean(existing.isPublic) : false;
        const baseHideLocation = existing ? Boolean(existing.hideLocation) : false;
        if (baseHideLocation) {
          // Respect privacy lock: do not record visited places while location privacy is ON
          return;
        }
        const nextTrips = Math.min(100000, (existing && typeof existing.tripsCount === 'number' ? Math.round(existing.tripsCount) : 0) + 1);
        const nextPlaces = Math.min(100000, (existing && typeof existing.placesCount === 'number' ? Math.round(existing.placesCount) : 0) + 1);
        const nextDist = Math.min(500000000, (existing && typeof existing.totalDistanceMeters === 'number' ? existing.totalDistanceMeters : 0) + safeDist);

        // Ensure parent profile exists first (required by Master Gate rule on create)
        await setDoc(profileRef, {
          ownerId: uid,
          displayName: baseName,
          photoURL: basePhoto,
          bio: baseBio,
          isPublic: basePublic,
          hideLocation: baseHideLocation,
          tripsCount: nextTrips,
          placesCount: nextPlaces,
          totalDistanceMeters: nextDist,
          updatedAt: serverTimestamp(),
        });

        const placeId = makePlaceId();
        await setDoc(doc(db, 'profiles', uid, 'visitedPlaces', placeId), {
          ownerId: uid,
          label: cleanLabel,
          address: cleanAddress,
          lat: input.lat,
          lng: input.lng,
          distanceMeters: safeDist,
          vehicleMode: input.vehicleMode,
          visitedAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Could not record visited place:', err);
      }
    },
    [user, uid]
  );

  const removeVisitedPlace = useCallback(
    async (placeId: string) => {
      if (!user || !uid || !myProfile) return;
      try {
        await deleteDoc(doc(db, 'profiles', uid, 'visitedPlaces', placeId));
        const nextPlacesCount = Math.max(0, myPlaces.length - 1);
        await updateDoc(doc(db, 'profiles', uid), {
          ownerId: uid,
          displayName: myProfile.displayName,
          photoURL: myProfile.photoURL,
          bio: myProfile.bio,
          isPublic: myProfile.isPublic,
          hideLocation: myProfile.hideLocation,
          tripsCount: myProfile.tripsCount,
          placesCount: nextPlacesCount,
          totalDistanceMeters: myProfile.totalDistanceMeters,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `profiles/${uid}/visitedPlaces/${placeId}`);
      }
    },
    [user, uid, myProfile, myPlaces.length]
  );

  const loadPublicProfiles = useCallback(async (): Promise<UserProfileData[]> => {
    try {
      const q = query(
        collection(db, 'profiles'),
        where('isPublic', '==', true),
        limit(30)
      );
      const snap = await getDocs(q);
      const list: UserProfileData[] = [];
      snap.forEach((docSnap) => {
        list.push(mapProfileDoc(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      return list;
    } catch (err) {
      console.error('Could not list public profiles:', err);
      return [];
    }
  }, []);

  const loadProfileById = useCallback(async (targetUid: string): Promise<RemoteProfileResult> => {
    if (!targetUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
      return { state: 'not_found' };
    }
    try {
      const snap = await getDoc(doc(db, 'profiles', targetUid));
      if (!snap.exists()) {
        return { state: 'not_found' };
      }
      const profile = mapProfileDoc(snap.id, snap.data() as Record<string, unknown>);
      // If location privacy is ON and caller is not the owner, skip querying visitedPlaces
      if (profile.hideLocation && targetUid !== uid) {
        return { state: 'ok', profile, places: [] };
      }
      const placesSnap = await getDocs(
        query(collection(db, 'profiles', targetUid, 'visitedPlaces'), limit(100))
      );
      const places: VisitedPlaceData[] = [];
      placesSnap.forEach((pSnap) => {
        places.push(mapPlaceDoc(pSnap.id, pSnap.data() as Record<string, unknown>));
      });
      places.sort((a, b) => b.visitedAtMs - a.visitedAtMs);
      return { state: 'ok', profile, places };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
        return { state: 'private' };
      }
      return { state: 'error' };
    }
  }, [uid]);

  return {
    myProfile,
    myPlaces,
    profileLoading,
    updateMyProfile,
    recordVisitedPlace,
    removeVisitedPlace,
    loadPublicProfiles,
    loadProfileById,
  };
}
