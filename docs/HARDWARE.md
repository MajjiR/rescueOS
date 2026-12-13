# Hardware guide: dongle, driver, antenna

A short guide for the **RTL-SDR Blog V3**, the dongle we use.

<img src="screenshots/hardware.jpg" width="420" alt="Walkie-talkie, antenna on a tripod, and the USB radio dongle">

**You need:** the dongle, its dipole antenna kit, a laptop or Raspberry Pi, and your walkie-talkies.
It only listens. It never transmits.

## 1. Put it together

1. Screw the antenna cable onto the gold SMA connector of the dongle. Finger-tight is enough.
2. Screw the antenna base onto the small tripod or the suction cup.
3. Fit the two **short** rods for walkie-talkies (see [Set the antenna](#3-set-the-antenna)).
4. Plug the dongle straight into the computer, not through a USB hub. It gets warm; that is normal.

## 2. Install the driver

### Windows

Do this once, with the dongle plugged in.

1. Download **Zadig** from [zadig.akeo.ie](https://zadig.akeo.ie) and run it as administrator.
2. Open **Options** and tick **List All Devices**.
3. Choose **Bulk-In, Interface (Interface 0)**. It may be called **RTL2832U** instead. The USB ID must
   read `0BDA 2838 00`.
4. Check that the box to the right of the arrow says **WinUSB**.
5. Press **Replace Driver** and wait until it finishes.

> Choose only the dongle. Replacing the driver of another device can stop your mouse, keyboard or
> sound from working.

If you move the dongle to another USB port, you may need to do this again.

### Raspberry Pi, Ubuntu and Debian

```bash
sudo apt install librtlsdr0 rtl-sdr
echo 'blacklist dvb_usb_rtl28xxu' | sudo tee /etc/modprobe.d/blacklist-rtl.conf
sudo reboot
```

The second line stops Linux from using the dongle as a TV receiver. After the restart, `rtl_test`
should find it. Press Ctrl+C to stop the test.

## 3. Set the antenna

**Walkie-talkies near 446 to 470 MHz: use the two short rods, pulled out fully (about 14 cm each).**

- Make both rods the same length.
- Stand them **upright**, one pointing up and one pointing down in a straight line. Walkie-talkies are
  held upright, and the antenna should match them.
- Put it high, near a window or with a clear view, and away from laptops and chargers.
- Indoors or for a short time outside only. The kit is not made for rain or lightning.

| Your radios | Frequency | Rods | Length of each rod |
| --- | --- | --- | --- |
| Licence-free PMR446 | 446.0 to 446.2 MHz | Short | 14 cm, fully out |
| Baofeng BF-888S, most channels | 462.1 to 463.5 MHz | Short | 14 cm, fully out |
| FRS / GMRS | 462.5 to 467.7 MHz | Short | 14 cm, fully out |
| VHF radios | about 160 MHz | Long | 42 cm (two sections) |

The length does not have to be exact. For another frequency, take **7125 ÷ MHz** for the length of one
side in centimetres, then subtract 2 cm for the metal inside the base.

## 4. Choose the frequency

| | |
| --- | --- |
| The dongle can tune | 500 kHz to 1766 MHz (below 24 MHz it uses a special mode that we do not use) |
| It hears at one time | A window of about 1.6 MHz in our listener |
| Our own setup | 13 channels from 462.125 to 463.525 MHz |

1. Start the listener: `python -m edge`. See the [installation guide](INSTALL.md#3-connect-the-walkie-talkies).
2. Open **Radio setup** and pick the preset for your handsets.
3. Press talk on a handset. A bright line appears on the waterfall. Click it to add that channel.

**How far does it hear?** That depends on the handset's power, walls and the height of the antenna, so
test it: walk around the site, talk from each corner, and check that the words arrive.

- **Far handsets are missed:** place the antenna higher first, then raise the gain a little (it starts at 14.4 dB).
- **Near handsets sound broken or appear on two channels:** lower the gain, or move at least a few metres away.

Only analogue FM radios work. Digital (DMR) and encrypted radios are not decoded.

Use only frequencies and handsets you are allowed to use, and tell your team they are being recorded.

## If something is wrong

| You see | Try |
| --- | --- |
| "No dongle" | Close SDR++, SDR# and similar programs, then do the driver step again |
| The dongle is missing in Zadig | Tick **List All Devices**, untick **Ignore Hubs or Composite Parents**, or try a USB 2.0 port |
| It worked before a Windows update | Run Zadig again |
| Nothing on the waterfall | Check the antenna screw, then press talk close to the antenna |

## Official pages

- [Quick start guide](https://www.rtl-sdr.com/rtl-sdr-quick-start-guide/)
- [V3 user guide](https://www.rtl-sdr.com/rtl-sdr-blog-v-3-dongles-user-guide/)
- [V3 datasheet (PDF)](https://www.rtl-sdr.com/wp-content/uploads/2018/02/RTL-SDR-Blog-V3-Datasheet.pdf)
- [Dipole antenna kit](https://www.rtl-sdr.com/using-our-new-dipole-antenna-kit/)
