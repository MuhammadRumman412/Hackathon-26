from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator


class RecommendRequest(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    station: Literal["ISB", "LHR", "KHI"]
    behaviour: Literal["B0", "B1", "B2", "B3"]
    budget_pkr: float = Field(ge=0)
    floor_area: float | None = Field(None, gt=0)
    area_unit: Literal["m2", "ft2"] = "m2"
    budget_scope: Literal["upgrade"] = "upgrade"
    mode: Literal["new_build", "retrofit"] = "new_build"
    plot_facing: Literal["N", "NE", "E", "SE", "S", "SW", "W", "NW"] | None = None
    current_wwr: Literal[0.15, 0.25, 0.40] | None = None
    include_ac_choice: bool = False
    include_pv: bool = False
    tariff_pkr_per_kwh: float | None = Field(None, ge=0)
    buyback_pkr_per_kwh: float | None = Field(None, ge=0)
    # Units the family used over the last 12 months (from their bill): scales the typical house.
    bill_yearly_kwh: float | None = Field(None, gt=0, le=200000)
    cop_cool: float | None = Field(None, gt=0)
    tariff_escalation_pct: float | None = Field(None, gt=-100)
    discount_rate_pct: float | None = Field(None, gt=-100)
    method: Literal["cpsat", "exhaustive", "greedy", "rules"] = "cpsat"
    objective: Literal["annual_net_cost", "grid_kwh"] = "annual_net_cost"

    @model_validator(mode="after")
    def check_retrofit(self) -> Self:
        if self.floor_area is not None:
            area = self.floor_area * (0.09290304 if self.area_unit == "ft2" else 1)
            if abs(area - 120) > 0.05:
                raise ValueError(
                    "Only the simulated 120 m² archetype (about 1292 ft²) is supported"
                )
        if self.mode == "retrofit" and (
            self.plot_facing is None or self.current_wwr is None
        ):
            raise ValueError("Retrofit requires plot_facing and current_wwr")
        return self
