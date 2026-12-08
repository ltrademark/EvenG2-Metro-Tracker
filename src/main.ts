import { createApp } from 'vue'
import App from './App.vue'
import { installLogCapture } from './diagnostics'
import 'leaflet/dist/leaflet.css'
import './theme.css'

// Before mounting, so everything logged while the app starts is in the debug report.
installLogCapture()
createApp(App).mount('#app')
