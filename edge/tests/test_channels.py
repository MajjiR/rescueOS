import pytest

from edge.radio.channels import DEFAULT_CONFIG, load_channels, plan_tuning


def test_shipped_config_loads():
    _, channels = load_channels(DEFAULT_CONFIG)
    assert channels[0].freq_hz == 462_125_000
    assert channels[0].folder == "462.125MHz_Walkie_1"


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
        load_channels(path)
