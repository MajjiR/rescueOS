import pytest

from edge.radio.channels import Settings, best_window, capacity, load_presets, load_settings, plan_tuning


def test_shipped_config_loads():
    channel = load_settings().channels[0]
    assert channel.freq_hz == 462_125_000
    assert channel.folder == "462.125MHz_Walkie_1"


@pytest.mark.parametrize("freqs", [
    [462.125e6],
    [446.00625e6 + i * 12_500 for i in range(16)],  # every licence-free channel in India
    [462.0e6, 463.5e6],
])
def test_tuning_covers_every_channel_and_avoids_the_centre(freqs):
    rate, centre = plan_tuning(freqs)
    for f in freqs:
        assert 20_000 <= abs(f - centre) <= 0.4 * rate + 1


def test_one_channel_uses_the_lowest_rate():
    assert plan_tuning([462.125e6])[0] == 256_000


def test_channels_too_far_apart_are_refused():
    with pytest.raises(ValueError, match="one dongle"):
        plan_tuning([150e6, 462e6])


@pytest.mark.parametrize("text, problem", [
    ("channels: []", "no channels"),
    ("channels: [{name: A}]", "freq_mhz"),
    ("channels: [{freq_mhz: 446, width_khz: 10}]", "width_khz"),
    ("channels: [{id: a, freq_mhz: 446}, {id: a, freq_mhz: 446.1}]", "same id"),
])
def test_config_mistakes_are_explained(tmp_path, text, problem):
    path = tmp_path / "c.yaml"
    path.write_text(text)
    with pytest.raises(ValueError, match=problem):
        load_settings(path)


def test_every_preset_works():
    heard = {}
    for preset in load_presets():
        settings = Settings.from_dict(preset)
        assert Settings.from_dict(settings.to_dict()) == settings
        heard[preset["id"]] = (len(settings.channels), len(settings.tuning()[2]))
    # (in the preset, heard at once): the rest are too far apart for one dongle
    assert heard == {"bf888s": (16, 13), "pmr446": (16, 16), "frs": (22, 15)}


def test_a_band_set_by_hand_hears_only_what_is_inside_it():
    settings = Settings.from_dict({"channels": [{"freq_mhz": 446}, {"freq_mhz": 448}], "rate": 1_024_000, "centre_mhz": 446.1})
    assert [c.freq_hz for c in settings.tuning()[2]] == [446e6]


def test_capacity_grows_with_the_band():
    assert capacity(256_000, 12.5) < capacity(2_048_000, 12.5) == 127


def test_best_window_of_nothing():
    assert best_window([]) == []
