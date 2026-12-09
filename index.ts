// Hintergrund-Tasks zuerst registrieren (Geofence muss vor dem App-Start definiert sein).
import './src/background';
import { registerRootComponent } from 'expo';
import App from './App';

registerRootComponent(App);
