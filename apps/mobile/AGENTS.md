# Mobile decisions

When product behavior changes, use the affected [screen specs](docs/screens/v2/)
and their linked requirements to resolve intent. Update the affected examples
and acceptance criteria. If the request conflicts with a product decision,
resolve that conflict before changing the behavior. Track deliberately
deferred work in the issue tracker.

The [Firebase contract](../../docs/implementation/firebase-contract.md) and
[moderation and rewards contract](../../docs/implementation/gamification-moderation-contract.md)
define shared behavior across clients. Coordinate contract changes before changing
what clients read or write.

For UI changes, check the [component catalog](docs/design-system/components.md)
before adding a shared component. Review loading, empty, error, partial and
completed states in each applicable theme at large text sizes. Check that meaning
survives without color and translations read naturally with long names.
See the [design checklist](docs/design-system/README.md) and
[active copy](docs/screens/housegains-localized-copy.md).
