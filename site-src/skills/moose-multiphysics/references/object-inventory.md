# Source-verified MOOSE object inventory

Everything here was grepped out of a real MOOSE checkout, not recalled. Where a
parameter name differs from what you'd guess, the difference is called out.

Verify anything with:
```bash
# --dump is a BOOLEAN; the filters are --dump-search / --json-search / --yaml-search.
# All three print a wall of MOOSE's own FunctorMaterial deprecation warnings.
./combined-opt --dump-search <ObjectName> 2>/dev/null | grep -v '^Stack frames\|^[0-9]*:'
./combined-opt --check-input -i file.i     # validate without solving
./combined-opt --list-constructed-objects  # every registered type name
grep -rl "type = <ObjectName>" ~/src/moose/{test,modules}/*/tests | head
```
Reading the `.C` is still faster than any of these: `addParam<>` /
`addRequiredParam<>` / `addCoupledVar<>` in `validParams()` is the whole contract,
and the constructor shows the residual.

---

## Axisymmetric RZ

- `coord_type = RZ` — a **top-level `[Mesh]` block parameter**. NOT a mesh
  generator parameter. Works alongside modern mesh generators.
- **x = radial (≥ 0), y = axial.**
- The **r = 0 axis needs no BC** — the Jacobian weight `2πr` vanishes.
- Also: `rz_coord_axis`, `rz_coord_blocks`, `rz_coord_origins`.
- 594 files in the repo use `coord_type = RZ`.
- Canonical example:
  `modules/combined/test/tests/gap_heat_transfer_mortar/finite-2d-rz/finite.i`

### Mesh generators

- `CartesianMeshGenerator` — `dim`, `dx`/`dy` (space-separated per-region
  widths), `ix`/`iy` (element counts per region), `subdomain_id` as a **flat**
  vector in **y-outer / x-inner** order. Boundaries `left right top bottom`
  exist, plus `_to_<block>` variants for internal faces.
- `RenameBlockGenerator` — `old_block` / `new_block`.
  **`old_block_id` / `new_block_name` are deprecated.**
- `GeneratedMeshGenerator` — the older all-in-one; still fine for a single block.
- `RevolveGenerator` — RZ → 3D wedge.

### `reactor` module mesh generators

`CoreMeshGenerator`, `AssemblyMeshGenerator`, `PinMeshGenerator`,
`PeripheralRingMeshGenerator`, `AdvancedConcentricCircleGenerator`,
`PolygonConcentricCircleMeshGenerator`, **`ControlDrumMeshGenerator`** (rotating
control drums — exactly what Kaleidos uses), `AzimuthalBlockSplitGenerator`,
`GapLineMeshGenerator`, `TriPinHexAssemblyGenerator`, `RevolveGenerator`.

---

## Heat conduction

`HeatConduction`, `HeatConductionTimeDerivative`, `HeatSource`,
`MatHeatSource`, `AnisoHeatConduction`, `HomogenizedHeatConduction`,
`SpecificHeatConductionTimeDerivative`, `ADHeatConduction`.

`MatHeatSource` takes `mat_prop` — feed it the `ParsedMaterial` fission rate
from the neutronics stage and the power shape transfers with no `Transfer`.

---

## Radiation

**`InfiniteCylinderRadiativeBC`** is the one you want for a concentric annulus
(e.g. RPV outer surface radiating to a surrounding shield). From
`modules/heat_transfer/src/bcs/InfiniteCylinderRadiativeBC.C`:

```
boundary_emissivity   (required, Real)
cylinder_emissivity   (default 1)
boundary_radius       (required) — radius of the radiating surface
cylinder_radius       (required) — radius of the enclosing cylinder
```
plus, from `RadiativeHeatFluxBCBase`:
```
Tinfinity                  (required, FunctionName — a FUNCTION, not a Real)
stefan_boltzmann_constant  (default 5.670367e-8)
```

It computes
`ε_b ε_c R_c / (ε_c R_c + ε_b R_b (1 − ε_c))` as the view-factor coefficient and
**does not query the mesh at all** — you supply both radii. `ADInfiniteCylinderRadiativeBC`
also exists. Example: `test/tests/radiative_bcs/radiative_bc_cyl.i`.

Others: `RayTracingViewFactor`, `ViewFactorObjectSurfaceRadiation`,
`SpecifiedViewFactor`, `ConstantViewFactorSurfaceRadiation`,
`GapFluxModelRadiation`, `GapFluxModelRadiative`,
`FunctorGapFluxModelRadiation`, `FunctionRadiativeBC`.

---

## Natural convection (Boussinesq, INSFV)

Template: **`modules/navier_stokes/test/tests/finite_volume/ins/natural_convection/fuel_cavity.i`**
— 2D axisymmetric natural convection coupled to solid conduction. Also
`natural_circulation_dogleg.i`, `linear_segregated/`,
`wcns/natural_convection/natural_circulation_pipe.i`, `radiation_s2s/`.

The full object set that example uses:

**Variables** — `INSFVVelocityVariable` (one per momentum component),
`INSFVPressureVariable`, `INSFVEnergyVariable`, `INSFVScalarFieldVariable`.

**UserObjects** — `INSFVRhieChowInterpolator`, wired to everything through
`[GlobalParams]`:
```
[GlobalParams]
  rhie_chow_user_object = rc
  advected_interp_method = upwind
  velocity_interp_method = rc
[]
```

**FVKernels** — `INSFVMassAdvection`, `INSFVMomentumTimeDerivative`,
`INSFVMomentumAdvection`, `INSFVMomentumDiffusion`, `INSFVMomentumPressure`,
**`INSFVMomentumBoussinesq`**, `INSFVEnergyTimeDerivative`,
`INSFVEnergyAdvection`, `FVDiffusion`.

`INSFVMomentumBoussinesq` parameters (from source):
```
T_fluid          (required, MooseFunctorName)
gravity          (required, RealVectorValue)
ref_temperature  (required, Real)
rho              (required, MooseFunctorName)   # NS::density
alpha_name       (optional, MooseFunctorName)  # thermal expansion; defaults to
                                               # the fluid_properties object
momentum_component
```

**Fluid↔solid wall coupling** — `FVConvectionCorrelationInterface`. This is the
object that lets the fluid energy equation and the solid conduction equation
exchange heat across a shared boundary without a `Transfer`.

**BCs** — `INSFVNoSlipWallBC`, `INSFVOutletPressureBC`,
`NSFVOutflowTemperatureBC`, `FVNeumannBC`, `FVDirichletBC`.

**Materials** — `ADGenericFunctorMaterial`, `INSFVEnthalpyFunctorMaterial`.

Alternatives if INSFV fights you: `PINSFVMomentumBoussinesq`,
`INSADBoussinesqBodyForce`, `LinearFVMomentumBoussinesq`,
`LinearFVMomentumBuoyancy`, or the `WCNSFV` physics group.

---

## Solid properties (`solid_properties` module)

- **`ThermalGraphiteProperties`** — `grade` is a **required `MooseEnum` whose
  only valid value is `H_451`**. Verified in source:
  `MooseEnum graphite_grade("H_451");`. **PCEA is NOT implemented.** For a
  PCEA-moderated design either proxy with H-451 (say so loudly in the design
  basis) or use `ThermalFunctionSolidProperties` with your own k(T), cp(T), ρ(T).
- `ThermalSS316Properties` — RPV / SS-316H.
- `ThermalUCProperties` — uranium carbide.
- `ThermalCompositeSiCProperties`
- `ThermalSolidPropertiesMaterial`, `ConstantDensityThermalSolidPropertiesMaterial`
- `ThermalFunctionSolidProperties` — the escape hatch: supply k(T), cp(T), ρ(T)
  as `Functions`.

## Fluid properties (`fluid_properties` module)

`HeliumFluidProperties`, `IdealGasFluidProperties`,
`IdealGasMixtureFluidProperties`, `CaloricallyImperfectGas`,
`CO2FluidProperties`, `NitrogenFluidProperties`, `HydrogenFluidProperties`,
`MethaneFluidProperties`, `Water97FluidProperties`, `HelmholtzFluidProperties`,
`BrineFluidProperties`, `NaClFluidProperties`, `FlibeFluidProperties`,
`FlinakFluidProperties`, `LeadFluidProperties`, `LeadBismuthFluidProperties`,
`LeadLithiumFluidProperties`, `SodiumProperties`, `SodiumSaturationFluidProperties`,
`NaKFluidProperties`, `SimpleFluidProperties`, `StiffenedGasFluidProperties`,
`TabulatedFluidProperties`, `TabulatedBicubicFluidProperties`,
`TemperaturePressureFunctionFluidProperties`, `HEMFluidProperties`,
`TwoPhase*FluidProperties`, `VaporMixtureFluidProperties`,
`MultiComponentFluidProperties`, `IdealRealGasMixtureFluidProperties`,
`SalineMoltenSaltFluidProperties`.

All of the above live in `modules/fluid_properties/src/fluidproperties/` and are
**always built**. The high-fidelity SBTL table libraries in
`modules/fluid_properties/contrib/{air,helium,carbon_dioxide,nitrogen,potassium,
saline,sodium}` are optional submodules with `update = none` in `.gitmodules`;
they gate `-DAIR_FP_ENABLED`, `-DHELIUM_FP_ENABLED` etc.

For an air jacket, `IdealGasFluidProperties` or `CaloricallyImperfectGas` is
plenty — Boussinesq only needs ρ₀, β, cp, k, μ.

---

## Modules present in a stock checkout

`chemical_reactions`, `combined`, `contact`, `electromagnetics`,
`external_petsc_solver`, `fluid_properties`, `fsi`, `functional_expansion_tools`,
`geochemistry`, `heat_transfer`, `level_set`, `misc`, `navier_stokes`,
`optimization`, `peridynamics`, `phase_field`, `porous_flow`, `ray_tracing`,
`rdg`, **`reactor`**, `scalar_transport`, `shifted_boundary_method`,
`solid_mechanics`, **`solid_properties`**, `stochastic_tools`, `subchannel`,
`tensor_mechanics`, **`thermal_hydraulics`**, `xfem`.

**Absent (export-controlled, 404 on GitHub):** Griffin, MAMMOTH, BISON,
Pronghorn, ELK, Cardinal. There is **no neutronics module** in open MOOSE.

---

## Executioners

`Steady`, `Transient`, `Eigenvalue`, **`NonlinearEigen`** (use this once cross
sections depend on temperature), `Optimize`, `SolveObjectOptimize`,
`TransientOptimize`.

## Outputs

`exodus = true` (works out of the box — libMesh bundles `contrib/exodusii` and
`contrib/netcdf`, and `m4/exodus.m4` defaults `enableexodus=$enablenetcdf`;
**no SEACAS package needed for a from-source build**), `csv = true`, `vtk = true`
(only if libMesh was built with VTK — the MOOSE default configure does **not**),
`xda = true`, `tecplot`, `gmv`, `nemesis`, `json`, `yaml`, `console`.

Post-processing in Python: **chigger** (`python/chigger`) reads Exodus directly;
**peacock** is the GUI. Both live in the repo's `python/` tree and are the uv side
of the split.
