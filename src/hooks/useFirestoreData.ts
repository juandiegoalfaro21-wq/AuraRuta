import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  clearLocalHistoryAndFavorites,
  loadLocalFavorites,
  loadLocalHistory,
  loadLocalPreferences,
  saveLocalFavorites,
  saveLocalHistory,
  saveLocalPreferences,
} from '../lib/storage';
import type {
  FavoritePlace,
  FuelType,
  ReportType,
  RoadReport,
  TripRecord,
  UserPreferences,
} from '../types/auraruta';

function toMillis(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export interface CreateReportPayload {
  type: ReportType;
  lat: number;
  lng: number;
  heading?: number | null;
  note?: string;
  fuelPrice?: number | null;
  fuelType?: FuelType | null;
  speedLimit?: number | null;
  anonymous?: boolean;
}

export function useFirestoreData() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [reports, setReports] = useState<RoadReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [myVotes, setMyVotes] = useState<Record<string, 'still_there' | 'not_there'>>({});

  const [favorites, setFavorites] = useState<FavoritePlace[]>(() => loadLocalFavorites());
  const [history, setHistory] = useState<TripRecord[]>(() => loadLocalHistory());
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadLocalPreferences());

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Public real-time active community reports (strict query: where status == 'active', limit 100)
  useEffect(() => {
    const path = 'reports';
    const q = query(
      collection(db, path),
      where('status', '==', 'active'),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: RoadReport[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (typeof d.lat === 'number' && typeof d.lng === 'number' && typeof d.type === 'string') {
            items.push({
              id: docSnap.id,
              type: d.type as ReportType,
              lat: d.lat,
              lng: d.lng,
              heading: typeof d.heading === 'number' ? d.heading : null,
              note: typeof d.note === 'string' ? d.note : null,
              fuelPrice: typeof d.fuelPrice === 'number' ? d.fuelPrice : null,
              fuelType: (d.fuelType as FuelType) || null,
              speedLimit: typeof d.speedLimit === 'number' ? d.speedLimit : null,
              status: d.status === 'cleared' ? 'cleared' : 'active',
              stillThereCount: typeof d.stillThereCount === 'number' ? d.stillThereCount : 0,
              notThereCount: typeof d.notThereCount === 'number' ? d.notThereCount : 0,
              createdBy: String(d.createdBy ?? ''),
              createdByName: String(d.createdByName ?? 'Conductor'),
              createdAtMs: toMillis(d.createdAt),
              updatedAtMs: toMillis(d.updatedAt),
            });
          }
        });
        items.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setReports(items);
        setReportsLoading(false);
        setReportsError(null);
      },
      (err) => {
        setReportsLoading(false);
        setReportsError('No se pudieron sincronizar los reportes comunitarios.');
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, []);

  // Private user-synced favorites, history, preferences when signed in
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) {
      setFavorites(loadLocalFavorites());
      setHistory(loadLocalHistory());
      setPreferences(loadLocalPreferences());
      setMyVotes({});
      return;
    }

    const favPath = `users/${uid}/favorites`;
    const favQ = query(
      collection(db, favPath),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubFav = onSnapshot(
      favQ,
      (snap) => {
        const list: FavoritePlace[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            label: String(d.label ?? ''),
            address: String(d.address ?? ''),
            lat: Number(d.lat ?? 0),
            lng: Number(d.lng ?? 0),
            category: (d.category as FavoritePlace['category']) || 'saved',
            createdAtMs: toMillis(d.createdAt),
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFavorites(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, favPath);
      }
    );

    const histPath = `users/${uid}/tripHistory`;
    const histQ = query(
      collection(db, histPath),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubHist = onSnapshot(
      histQ,
      (snap) => {
        const list: TripRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            originLabel: String(d.originLabel ?? ''),
            destLabel: String(d.destLabel ?? ''),
            originLat: Number(d.originLat ?? 0),
            originLng: Number(d.originLng ?? 0),
            destLat: Number(d.destLat ?? 0),
            destLng: Number(d.destLng ?? 0),
            distanceMeters: Number(d.distanceMeters ?? 0),
            durationSeconds: Number(d.durationSeconds ?? 0),
            avgSpeedKmh: Number(d.avgSpeedKmh ?? 0),
            fuelSavedLiters: Number(d.fuelSavedLiters ?? 0),
            vehicleMode: (d.vehicleMode as TripRecord['vehicleMode']) || 'auto',
            createdAtMs: toMillis(d.createdAt),
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setHistory(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, histPath);
      }
    );

    const prefRef = doc(db, 'users', uid, 'settings', 'preferences');
    getDoc(prefRef)
      .then((snap) => {
        if (snap.exists()) {
          const d = snap.data();
          const loaded: UserPreferences = {
            themeMode: (d.themeMode as UserPreferences['themeMode']) || 'auto',
            vehicleMode: (d.vehicleMode as UserPreferences['vehicleMode']) || 'auto',
            voiceVolume: typeof d.voiceVolume === 'number' ? d.voiceVolume : 0.85,
            voiceMuted: Boolean(d.voiceMuted),
            christmasMode: Boolean(d.christmasMode),
            avoidTolls: Boolean(d.avoidTolls),
            avoidHighways: Boolean(d.avoidHighways),
            avoidFerries: Boolean(d.avoidFerries),
            alertRadiusMeters:
              typeof d.alertRadiusMeters === 'number' ? d.alertRadiusMeters : 600,
          };
          setPreferences(loaded);
          saveLocalPreferences(loaded);
        }
      })
      .catch((err) => {
        console.error('Could not load preferences:', err);
      });

    return () => {
      unsubFav();
      unsubHist();
    };
  }, [authReady, uid]);

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        saveLocalPreferences(next);
        if (user && user.emailVerified) {
          const prefPath = `users/${user.uid}/settings/preferences`;
          void setDoc(doc(db, 'users', user.uid, 'settings', 'preferences'), {
            ownerId: user.uid,
            themeMode: next.themeMode,
            vehicleMode: next.vehicleMode,
            voiceVolume: Math.min(1, Math.max(0, next.voiceVolume)),
            voiceMuted: next.voiceMuted,
            christmasMode: next.christmasMode,
            avoidTolls: next.avoidTolls,
            avoidHighways: next.avoidHighways,
            avoidFerries: next.avoidFerries,
            alertRadiusMeters: Math.min(5000, Math.max(100, next.alertRadiusMeters)),
            updatedAt: serverTimestamp(),
          }).catch((err) => {
            handleFirestoreError(err, OperationType.WRITE, prefPath);
          });
        }
        return next;
      });
    },
    [user]
  );

  const createReport = useCallback(
    async (payload: CreateReportPayload): Promise<RoadReport> => {
      if (!user) {
        throw new Error('AUTH_REQUIRED');
      }
      const reportId = makeDocId('rep');
      const reportRef = doc(db, 'reports', reportId);
      const displayName = payload.anonymous
        ? 'Conductor anónimo'
        : (user.displayName?.split(' ')[0] || 'Conductor').slice(0, 60);
      const noteClean = payload.note?.trim().slice(0, 160) || null;
      const fuelPriceClean =
        payload.type === 'fuel' &&
        typeof payload.fuelPrice === 'number' &&
        payload.fuelPrice > 0 &&
        payload.fuelPrice <= 10000
          ? Number(payload.fuelPrice.toFixed(3))
          : null;
      const speedLimitClean =
        payload.type === 'radar' &&
        typeof payload.speedLimit === 'number' &&
        payload.speedLimit >= 10 &&
        payload.speedLimit <= 200
          ? Math.round(payload.speedLimit)
          : null;
      const headingClean =
        typeof payload.heading === 'number' && payload.heading >= 0 && payload.heading <= 360
          ? Math.round(payload.heading)
          : null;

      try {
        await setDoc(reportRef, {
          type: payload.type,
          lat: payload.lat,
          lng: payload.lng,
          heading: headingClean,
          note: noteClean,
          fuelPrice: fuelPriceClean,
          fuelType: payload.type === 'fuel' ? payload.fuelType ?? 'regular' : null,
          speedLimit: speedLimitClean,
          status: 'active',
          stillThereCount: 1,
          notThereCount: 0,
          createdBy: user.uid,
          createdByName: displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
      }

      return {
        id: reportId,
        type: payload.type,
        lat: payload.lat,
        lng: payload.lng,
        heading: headingClean,
        note: noteClean,
        fuelPrice: fuelPriceClean,
        fuelType: payload.type === 'fuel' ? payload.fuelType ?? 'regular' : null,
        speedLimit: speedLimitClean,
        status: 'active',
        stillThereCount: 1,
        notThereCount: 0,
        createdBy: user.uid,
        createdByName: displayName,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
    },
    [user]
  );

  const voteReport = useCallback(
    async (report: RoadReport, vote: 'still_there' | 'not_there') => {
      if (!user) {
        throw new Error('AUTH_REQUIRED');
      }
      const voteRef = doc(db, 'reports', report.id, 'votes', user.uid);
      const reportRef = doc(db, 'reports', report.id);

      try {
        const existingVoteSnap = await getDoc(voteRef);
        const prevVote = existingVoteSnap.exists()
          ? (existingVoteSnap.data().vote as 'still_there' | 'not_there')
          : myVotes[report.id] ?? null;

        if (prevVote === vote) {
          return;
        }

        let nextStill = report.stillThereCount;
        let nextNot = report.notThereCount;

        if (vote === 'still_there') {
          nextStill += 1;
          if (prevVote === 'not_there') nextNot = Math.max(0, nextNot - 1);
        } else {
          nextNot += 1;
          if (prevVote === 'still_there') nextStill = Math.max(0, nextStill - 1);
        }

        const nextStatus: 'active' | 'cleared' =
          nextNot >= 3 && nextNot > nextStill ? 'cleared' : 'active';

        const batch = writeBatch(db);
        batch.set(voteRef, {
          userId: user.uid,
          vote,
          updatedAt: serverTimestamp(),
        });
        batch.update(reportRef, {
          stillThereCount: nextStill,
          notThereCount: nextNot,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        setMyVotes((prev) => ({ ...prev, [report.id]: vote }));
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `reports/${report.id}/votes/${user.uid}`);
      }
    },
    [user, myVotes]
  );

  const clearOwnReport = useCallback(
    async (reportId: string) => {
      if (!user) throw new Error('AUTH_REQUIRED');
      try {
        await updateDoc(doc(db, 'reports', reportId), {
          status: 'cleared',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
      }
    },
    [user]
  );

  const addFavorite = useCallback(
    async (fav: Omit<FavoritePlace, 'id' | 'createdAtMs'>) => {
      const id = makeDocId('fav');
      const cleanLabel = fav.label.trim().slice(0, 60) || 'Lugar';
      const cleanAddress = fav.address.trim().slice(0, 200) || cleanLabel;
      const newFav: FavoritePlace = {
        id,
        label: cleanLabel,
        address: cleanAddress,
        lat: fav.lat,
        lng: fav.lng,
        category: fav.category,
        createdAtMs: Date.now(),
      };

      if (!user) {
        setFavorites((prev) => {
          const next = [newFav, ...prev].slice(0, 50);
          saveLocalFavorites(next);
          return next;
        });
        return;
      }

      const favPath = `users/${user.uid}/favorites/${id}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'favorites', id), {
          ownerId: user.uid,
          label: cleanLabel,
          address: cleanAddress,
          lat: fav.lat,
          lng: fav.lng,
          category: fav.category,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, favPath);
      }
    },
    [user]
  );

  const removeFavorite = useCallback(
    async (id: string) => {
      if (!user) {
        setFavorites((prev) => {
          const next = prev.filter((f) => f.id !== id);
          saveLocalFavorites(next);
          return next;
        });
        return;
      }
      const favPath = `users/${user.uid}/favorites/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'favorites', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, favPath);
      }
    },
    [user]
  );

  const recordTrip = useCallback(
    async (trip: Omit<TripRecord, 'id' | 'createdAtMs'>) => {
      const id = makeDocId('trip');
      const originLabel = trip.originLabel.trim().slice(0, 140) || 'Mi ubicación';
      const destLabel = trip.destLabel.trim().slice(0, 140) || 'Destino';
      const entry: TripRecord = {
        ...trip,
        id,
        originLabel,
        destLabel,
        createdAtMs: Date.now(),
      };

      if (!user) {
        setHistory((prev) => {
          const next = [entry, ...prev].slice(0, 50);
          saveLocalHistory(next);
          return next;
        });
        return;
      }

      const histPath = `users/${user.uid}/tripHistory/${id}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'tripHistory', id), {
          ownerId: user.uid,
          originLabel,
          destLabel,
          originLat: trip.originLat,
          originLng: trip.originLng,
          destLat: trip.destLat,
          destLng: trip.destLng,
          distanceMeters: Math.max(0, trip.distanceMeters),
          durationSeconds: Math.max(0, trip.durationSeconds),
          avgSpeedKmh: Math.min(350, Math.max(0, trip.avgSpeedKmh)),
          fuelSavedLiters: Math.min(500, Math.max(0, trip.fuelSavedLiters)),
          vehicleMode: trip.vehicleMode,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, histPath);
      }
    },
    [user]
  );

  const removeTrip = useCallback(
    async (id: string) => {
      if (!user) {
        setHistory((prev) => {
          const next = prev.filter((t) => t.id !== id);
          saveLocalHistory(next);
          return next;
        });
        return;
      }
      const histPath = `users/${user.uid}/tripHistory/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'tripHistory', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, histPath);
      }
    },
    [user]
  );

  const clearLocalData = useCallback(() => {
    clearLocalHistoryAndFavorites();
    if (!user) {
      setFavorites([]);
      setHistory([]);
    }
  }, [user]);

  return {
    user,
    authReady,
    reports,
    reportsLoading,
    reportsError,
    myVotes,
    favorites,
    history,
    preferences,
    updatePreferences,
    createReport,
    voteReport,
    clearOwnReport,
    addFavorite,
    removeFavorite,
    recordTrip,
    removeTrip,
    clearLocalData,
  };
}
