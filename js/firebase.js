/**
 * Firebase, Firestore & Auth Initialization Module (Firebase JS SDK v13.5.0)
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-analytics.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  onSnapshot,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyB-J7K4xr36rsYq_Q-vMoi4mhZLNoih2fI",
  authDomain: "academic-timetable.firebaseapp.com",
  projectId: "academic-timetable",
  storageBucket: "academic-timetable.firebasestorage.app",
  messagingSenderId: "792997085882",
  appId: "1:792997085882:web:d536f0acb96814e85eb883",
  measurementId: "G-KZBVQ76V2T"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

let analytics = null;
try {
  analytics = getAnalytics(app);
} catch (err) {
  console.warn("Firebase Analytics unavailable:", err);
}

// Initialize Cloud Firestore
const db = getFirestore(app);

// Initialize Firebase Authentication safely (never blocks app if Auth is disabled)
let auth = null;
try {
  auth = getAuth(app);
} catch (err) {
  console.warn("Firebase Auth unavailable:", err);
}

export {
  app,
  analytics,
  db,
  auth,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
};
