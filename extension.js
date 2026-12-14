import St from 'gi://St';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Clutter from 'gi://Clutter';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js'; // https://gitlab.gnome.org/GNOME/gnome-shell/-/tree/main/js/ui
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import * as Misc from './src/misc.js';
import * as Timer from './src/Timer.js';
import * as Stopwatch from './src/Stopwatch.js';
import * as Settings from './src/Settings.js';
import * as Hotkey from './src/Hotkey.js';
import { AudioPlayer } from './src/AudioPlayer.js';

export default class TimerExtension extends Extension {
   enable() {
      this.timer = new Timer.Timer();
      this.stopwatch = new Stopwatch.Stopwatch();
      this.mode = 'timer';

      this.settings = new Settings.Settings(this.getSettings());
      this.audioPlayer = new AudioPlayer();
            
      this.panelButton = new PanelMenu.Button(0, "MainButton", false);      
      this.panelButton.add_style_class_name('simple-timer-panel-button');
      
      // MAIN PANEL
      this.icon = new St.Icon({ icon_name: 'alarm-symbolic', style_class: 'system-status-icon' });
      this.timerLabel = new St.Label({ text: '0:00', y_expand: true, y_align: Clutter.ActorAlign.CENTER });
      this.timerLabel.hide();      
      
      this.panelButtonLayout = new St.BoxLayout();
      this.panelButtonLayout.add_child(this.icon);
      this.panelButtonLayout.add_child(this.timerLabel);
            
      
      // Timer Input Field            
      this.menuTimerInputEntry = new St.Entry({
         name: 'time',
         primary_icon : new St.Icon({ icon_name : 'media-playback-start-symbolic', icon_size : 24 }),
         can_focus : true,
         hint_text: _("Enter countdown time..."),
         x_expand : true,
         y_expand : true,
         text: this.settings.getLastTimerInput(),
      });

      // Focus Input field when panel is opened
      this.panelButton.menu.connect('open-state-changed', (menu, isOpen) => {
         if (isOpen) {
            this.menuOpeningDelayID = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
               this.menuTimerInputEntry.grab_key_focus();
               this.menuOpeningDelayID = null;
               return GLib.SOURCE_REMOVE;
            });
         }
      });

      this.menuTimerInputEntry.set_input_purpose(Clutter.TIME);
      this.menuTimerInputEntry.clutter_text.set_max_length(12);

      // Input Field Event Management
      this.menuTimerInputEntry.clutter_text.connect('activate', ()=> {
         this.timerStart();
      });
      this.menuTimerInputEntry.connect('primary-icon-clicked', () => { 
         this.timerStart();
      });
      
      // Timer-Input Text Change Event Handling
      this.menuTimerInputEntry.clutter_text.connect('text-changed', ()=> {
         let text = this.menuTimerInputEntry.get_text();                  
         let newText = "";

         // This filters the time input based on its format, either as a colon-separated format like "3:00:00" or a letter format like "2h 47m 12s".
         if (Misc.getTimeInputFormat(text) === Misc.TimeInputFormat.LETTERS) {
            newText = Misc.timeInputLetterHandler(text);
         } else {
            newText = Misc.timeInputColonHandler(text);
         }

         // If the input filter has changed the input, we update the text input field with the corrected text.
         if (text != newText) {
            this.menuTimerInputEntry.set_text(newText);
         }         
      });      
      
      this.itemInput = new PopupMenu.PopupBaseMenuItem({
         reactive : false,
         can_focus : false
      });
      this.itemInput.add_child(this.menuTimerInputEntry);
      this.panelButton.menu.addMenuItem(this.itemInput);
            
      // PANEL-MENU
      let boxMenuItem = new PopupMenu.PopupBaseMenuItem({ reactive: false, can_focus: false });
      let boxLayout = new St.BoxLayout({ x_align: Clutter.ActorAlign.CENTER, x_expand: true });      
      boxMenuItem.add_child(boxLayout);

      // Resume Button
      this.menuButtonResume = new PopupMenu.PopupImageMenuItem("", "media-playback-start-symbolic", {style_class: 'control-button'});
      this.menuButtonResume.connect('activate', () => {
         if (this.mode === 'timer') {
            if (this.timer.isFinished() || this.timer.isStopped()) {
               this.timerStart();
            } else {
               this.timer.resume();
               this.updatePanelDisplay();
            }
         } else {
            if (this.stopwatch.isStopped()) {
               this.stopwatchStart();
            } else {
               this.stopwatch.resume();
               this.updatePanelDisplay();
            }
         }
      });
      boxLayout.add_child(this.menuButtonResume);
      this.panelButton.menu.addMenuItem(boxMenuItem);

      // Pause Button
      this.menuButtonPause = new PopupMenu.PopupImageMenuItem("", "media-playback-pause-symbolic", {style_class: 'control-button'});
      this.menuButtonPause.connect('activate', () => {
         this.activeCounter.pause();
         this.updatePanelDisplay();
      });
      boxLayout.add_child(this.menuButtonPause);

      // STOP Button
      this.menuButtonStop = new PopupMenu.PopupImageMenuItem("", "media-playback-stop-symbolic", {style_class: 'control-button'});
      this.menuButtonStop.connect('activate', () => {
         if (this.mode === 'timer') {
            this.audioPlayer.stop();
         }
         this.activeCounter.reset();
         this.updatePanelDisplay();
      });
      boxLayout.add_child(this.menuButtonStop);
      
      this.panelButton.add_child(this.panelButtonLayout);      
      
      // Create a separator
      this.panelButton.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

      // BOTTOM ROW: Mode toggle (Timer/Stopwatch) and Settings
      let bottomBoxMenuItem = new PopupMenu.PopupBaseMenuItem({ reactive: false, can_focus: false });
      let bottomBoxLayout = new St.BoxLayout({ x_align: Clutter.ActorAlign.CENTER, x_expand: true });
      bottomBoxMenuItem.add_child(bottomBoxLayout);

      // Mode toggle button: switches between Timer and Stopwatch mode.
      this.menuButtonModeToggle = new St.Button({
         style_class: 'control-button mode-toggle-button',
         can_focus: true,
         reactive: true,
         track_hover: true,
      });
      this.modeToggleLabel = new St.Label({ text: _("Stopwatch"), y_align: Clutter.ActorAlign.CENTER });
      this.menuButtonModeToggle.set_child(this.modeToggleLabel);
      this.menuButtonModeToggle.connect('clicked', () => {
         this.toggleMode();
      });
      bottomBoxLayout.add_child(this.menuButtonModeToggle);

      // Settings entry
      this.settingsMenuItem = new PopupMenu.PopupImageMenuItem('', 'preferences-system-symbolic', {style_class: 'control-button'});
      this.settingsMenuItem.x_align = Clutter.ActorAlign.CENTER;
      this.settingsMenuItem.connect('activate', () => {
         this.openPreferences();
      });
      bottomBoxLayout.add_child(this.settingsMenuItem);

      this.panelButton.menu.addMenuItem(bottomBoxMenuItem);

      // Adds the panel button to the status area, positioned on the right side of the panel.
      Main.panel.addToStatusArea(this.uuid, this.panelButton, 0, "right");

      // Start
      this.updateMenuButtonVisibilty();
      this.initMainLoop();

      // Check if the timer/stopwatch is still running, and if it is -> reload the running view
      this.timer.update();
      this.stopwatch.update();
      this.updatePanelDisplay();

      this.hotkey = new Hotkey.Hotkey(this.settings, this.settings.getAlertStartHotkeyID(), this.timerStart.bind(this));
   }

   disable() {
      // The Session-Mode "unlock-dialog" is needed because the timer should also be working on the lock screen.

      if (this.hotkey) {
         this.hotkey.free();
         this.hotkey = null;
      }

      if (this.audioPlayer) {
         this.audioPlayer.stop();
         this.audioPlayer = null;
      }

      if (this.menuOpeningDelayID) {
         GLib.Source.remove(this.menuOpeningDelayID);
         this.menuOpeningDelayID = null;
      }
      
      this.freeMainLoop();
      
      // Explicitly destroy and release all objects owned by this extension (review guidelines: destroy all objects).
      if (this.icon) this.icon.destroy();
      if (this.timerLabel) this.timerLabel.destroy();
      if (this.panelButtonLayout) this.panelButtonLayout.destroy();
      if (this.menuTimerInputEntry) this.menuTimerInputEntry.destroy();
      if (this.itemInput) this.itemInput.destroy();
      if (this.menuButtonResume) this.menuButtonResume.destroy();
      if (this.menuButtonPause) this.menuButtonPause.destroy();
      if (this.menuButtonStop) this.menuButtonStop.destroy();
      if (this.menuButtonModeToggle) this.menuButtonModeToggle.destroy();

      this.icon = null;
      this.timerLabel = null;
      this.panelButtonLayout = null;
      this.menuTimerInputEntry = null;
      this.itemInput = null;
      this.menuButtonResume = null;
      this.menuButtonPause = null;
      this.menuButtonStop = null;
      this.menuButtonModeToggle = null;
      this.modeToggleLabel = null;

      this.panelButton.destroy();
      this.panelButton = null;
      this.timer = null;
      this.stopwatch = null;
      this.settings = null;
   }
   
   // Returns whichever counter (Timer or Stopwatch) is active for the current mode.
   get activeCounter() {
      return this.mode === 'stopwatch' ? this.stopwatch : this.timer;
   }

   // Shows Start/Input Timer or Stop Button in the Menu, depending on the current counter state [running/stopped].
   updateMenuButtonVisibilty() {
      //showStartEntry ? this.menuTimerInputEntry.show() : this.menuTimerInputEntry.hide();
      const counter = this.activeCounter;
      this.handleButtonStyle(this.menuButtonStop, !counter.isStopped());
      this.handleButtonStyle(this.menuButtonPause, counter.isRunning());
      this.handleButtonStyle(this.menuButtonResume, !counter.isRunning());
   }

   // Switches between Timer and Stopwatch mode, updating the UI to match.
   toggleMode() {
      this.mode = (this.mode === 'timer') ? 'stopwatch' : 'timer';

      if (this.mode === 'timer') {
         this.itemInput.show();
         this.icon.icon_name = 'alarm-symbolic';
         this.modeToggleLabel.set_text(_("Stopwatch"));
      } else {
         this.itemInput.hide();
         this.icon.icon_name = 'preferences-system-time-symbolic';
         this.modeToggleLabel.set_text(_("Timer"));
      }

      this.updatePanelDisplay();
   }

   initMainLoop() {
      // Update Timer
      this.timeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
         this.timer.update();
         this.stopwatch.update();
         this.updateTimerLabel();

         if (this.timer.isFinished() && !this.timer.isNotificationSent()) {
            this.timer.setNotificationSent();
            this.createTimerFinishedAlert();
            if (this.mode === 'timer') {
               this.updateMenuButtonVisibilty();
            }
         }

         this.updateTimerLabelStyle();

         return GLib.SOURCE_CONTINUE;
      });
   }

   freeMainLoop() {
      GLib.Source.remove(this.timeout);
      this.timeout = null;
   }

   // Starts the timer and sets the countdown time.
   timerStart() {
      let timeSeconds = Misc.parseTimeInput( this.menuTimerInputEntry.get_text() );

      if (timeSeconds > 0) {
         this.settings.setLastTimerInput(this.menuTimerInputEntry.get_text());
         this.timer.start(timeSeconds);
         this.updatePanelDisplay();
      }
   }

   // Starts the stopwatch counting up from zero.
   stopwatchStart() {
      this.stopwatch.start();
      this.updatePanelDisplay();
   }

   // Shows the panel label/icon and refreshes the controls for whichever counter is active.
   updatePanelDisplay() {
      const counter = this.activeCounter;

      this.updateTimerLabel();
      this.updateTimerLabelStyle();

      if (!counter.isStopped()) {
         this.timerLabel.show();
         this.icon.hide();
         this.menuButtonStop.show();
      } else {
         this.timerLabel.hide();
         this.icon.show();
      }

      this.updateMenuButtonVisibilty();
   }

   // Updates the timer-label with the current time left (Timer mode) or elapsed time (Stopwatch mode).
   updateTimerLabel() {
      const counter = this.activeCounter;
      const seconds = this.mode === 'stopwatch' ? counter.elapsedSeconds : counter.timeLeftSeconds;
      this.timerLabel.set_text( Misc.formatTime(seconds) );
   }

   // Shows the label in a different style depending on wether an alert was triggered, or not.
   updateTimerLabelStyle() {
      if (this.timerLabel) {
         const counter = this.activeCounter;
         let style = '';

         if (this.mode === 'timer' && counter.isFinished()) {
            style = 'countdown-alert';
         } else if (counter.isPaused()) {
            style = 'countdown-paused';
         } else {
            style = 'countdown';
         }

         if (this.timerLabel.style_class != style) {
            this.timerLabel.style_class = style;
         }
      }
   }
   
   // Swichtes style classes depending on button active status.
   handleButtonStyle(button, active) {
      button.sensitive = active;

      if (active) {
         button.remove_style_class_name('img-button-inactive');
      } else {
         button.add_style_class_name('img-button-inactive');
      }
   }
   
   // Alert by sending a notification and a sound effect.
   createTimerFinishedAlert() {
      const defaultAudioFile = GLib.build_filenamev([this.path, '/sfx/Polite.wav']);
      const customAudioFile = this.settings.getCustomAlertSfxFile();
      const audioFile = Misc.fileExists(customAudioFile) ? customAudioFile : defaultAudioFile;

      this.audioPlayer.play(audioFile);
      
      // Send Notification
      const systemSource = MessageTray.getSystemSource();
      const notification = new MessageTray.Notification({
         source: systemSource,
         title: 'Timer',
         body: 'The timer has finished!',
         gicon: new Gio.ThemedIcon({name: 'alarm-symbolic'}),
         // Same as `gicon`, but takes a themed icon name
         iconName: 'alarm-symbolic'
      });
      systemSource.addNotification(notification);     
   }      
}
