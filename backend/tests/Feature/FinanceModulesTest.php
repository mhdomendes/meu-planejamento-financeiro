<?php

namespace Tests\Feature;

use App\Models\BalanceAccount;
use App\Models\BalanceMovement;
use App\Models\Category;
use App\Models\Expense;
use App\Models\Investment;
use App\Models\MonthlyPlan;
use App\Models\PurchaseGoal;
use App\Services\MonthlyPlanService;
use Database\Seeders\BalanceAccountSeeder;
use Database\Seeders\CategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class FinanceModulesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            CategorySeeder::class,
            BalanceAccountSeeder::class,
        ]);
    }

    public function test_it_creates_lists_and_deletes_monthly_expenses(): void
    {
        app(MonthlyPlanService::class)->create('2026-11-01', 4500, 500);
        $category = Category::query()->where('name', 'Despesas essenciais')->firstOrFail();

        $created = $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $category->id,
            'description' => 'Conta de energia',
            'amount' => 145.50,
            'payment_method' => 'credit_card',
        ])->assertCreated()
            ->assertJsonPath('data.category', 'Despesas essenciais')
            ->assertJsonPath('data.amount', '145.50')
            ->assertJsonPath('data.payment_method', 'credit_card')
            ->assertJsonPath('data.paid', false);

        $expenseId = $created->json('data.id');

        $this->patchJson("/api/expenses/{$expenseId}/paid", [
            'paid' => true,
        ])->assertOk()
            ->assertJsonPath('data.paid', true);

        $this->assertDatabaseHas('expenses', [
            'id' => $expenseId,
            'paid' => true,
            'payment_method' => 'credit_card',
        ]);

        $this->getJson('/api/expenses?month=2026-11-01')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.description', 'Conta de energia')
            ->assertJsonPath('data.0.paid', true);

        $this->deleteJson("/api/expenses/{$expenseId}")
            ->assertOk()
            ->assertJsonPath('data', null);

        $this->assertDatabaseMissing('expenses', ['id' => $expenseId]);
    }

    public function test_it_lists_expenses_by_payment_method_then_category(): void
    {
        app(MonthlyPlanService::class)->create('2026-11-01', 4500, 500);
        $essential = Category::query()->where('name', 'Despesas essenciais')->firstOrFail();
        $lifestyle = Category::query()->where('name', 'Estilo de vida')->firstOrFail();

        $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $lifestyle->id,
            'description' => 'PIX estilo',
            'amount' => 10,
            'payment_method' => 'pix',
        ])->assertCreated();

        $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $essential->id,
            'description' => 'Cartão essencial',
            'amount' => 20,
            'payment_method' => 'credit_card',
        ])->assertCreated();

        $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $essential->id,
            'description' => 'PIX essencial',
            'amount' => 30,
            'payment_method' => 'pix',
        ])->assertCreated();

        $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $lifestyle->id,
            'description' => 'Cartão estilo',
            'amount' => 40,
            'payment_method' => 'credit_card',
        ])->assertCreated();

        $response = $this->getJson('/api/expenses?month=2026-11-01')->assertOk();

        $this->assertSame(
            ['Cartão essencial', 'Cartão estilo', 'PIX essencial', 'PIX estilo'],
            array_column($response->json('data'), 'description'),
        );
    }

    public function test_it_creates_lists_updates_and_deletes_investments(): void
    {
        Storage::fake('public');
        $logo = UploadedFile::fake()->image('logo.png');

        $created = $this->post('/api/investments', [
            'ticker' => 'PETR4',
            'type' => 'acoes',
            'quantity' => '10.50000000',
            'quote_value' => '37.2500',
            'ideal_percentage' => '15.00',
            'logo' => $logo,
        ])->assertCreated()
            ->assertJsonPath('data.ticker', 'PETR4')
            ->assertJsonPath('data.type', 'acoes');

        $investmentId = $created->json('data.id');
        $this->assertSame(
            "/api/investments/{$investmentId}/logo",
            $created->json('data.logo_url'),
        );
        $investment = Investment::query()->findOrFail($investmentId);
        $logoPath = $investment->logo_path;
        Storage::disk('public')->assertExists($logoPath);

        $this->getJson('/api/investments')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.quote_value', '37.2500')
            ->assertJsonPath('data.0.ideal_percentage', '15.00');

        $this->get("/api/investments/{$investmentId}/logo")->assertOk();

        $this->patchJson("/api/investments/{$investmentId}", [
            'ticker' => 'PETR4',
            'type' => 'caixa',
            'quantity' => '12',
            'quote_value' => '38',
            'ideal_percentage' => '20',
        ])->assertOk()
            ->assertJsonPath('data.type', 'caixa')
            ->assertJsonPath('data.logo_url', "/api/investments/{$investmentId}/logo");

        $this->assertSame($logoPath, $investment->fresh()->logo_path);

        $replacementLogo = UploadedFile::fake()->image('replacement.png');
        $this->post("/api/investments/{$investmentId}", [
            '_method' => 'PATCH',
            'ticker' => 'PETR4',
            'type' => 'acoes',
            'quantity' => '12',
            'quote_value' => '38',
            'ideal_percentage' => '20',
            'logo' => $replacementLogo,
        ])->assertOk()
            ->assertJsonPath('data.type', 'acoes');

        $replacementLogoPath = $investment->fresh()->logo_path;
        $this->assertNotSame($logoPath, $replacementLogoPath);
        Storage::disk('public')->assertExists($replacementLogoPath);
        Storage::disk('public')->assertMissing($logoPath);

        $this->deleteJson("/api/investments/{$investmentId}")
            ->assertOk()
            ->assertJsonPath('data', null);

        Storage::disk('public')->assertMissing($replacementLogoPath);
        $this->assertDatabaseMissing('investments', ['id' => $investmentId]);
    }

    public function test_it_rejects_an_invalid_investment_type_or_ideal_percentage(): void
    {
        $this->postJson('/api/investments', [
            'ticker' => 'INVALID',
            'type' => 'crypto',
            'quantity' => 1,
            'quote_value' => 10,
            'ideal_percentage' => 120,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['type', 'ideal_percentage']);
    }

    public function test_it_creates_and_fetches_a_monthly_plan_through_the_api(): void
    {
        $this->postJson('/api/monthly-plans', [
            'month' => '2026-11-01',
            'normal_income' => 4500,
            'extra_income' => 500,
        ])->assertCreated()
            ->assertJsonPath('data.month', '2026-11-01')
            ->assertJsonCount(3, 'data.budgets');

        $this->getJson('/api/monthly-plans/2026-11-01')
            ->assertOk()
            ->assertJsonPath('data.normal_income', '4500.00');
    }

    public function test_it_returns_null_when_a_monthly_plan_does_not_exist(): void
    {
        $this->getJson('/api/monthly-plans/2026-10-01')
            ->assertOk()
            ->assertExactJson(['data' => null]);
    }

    public function test_it_updates_monthly_plan_income_and_recalculates_category_budgets(): void
    {
        $plan = app(MonthlyPlanService::class)->create('2026-11-01', 4500, 500);

        $this->patchJson("/api/monthly-plans/{$plan->id}", [
            'normal_income' => 6000,
            'extra_income' => 1000,
        ])->assertOk()
            ->assertJsonPath('data.normal_income', '6000.00')
            ->assertJsonPath('data.extra_income', '1000.00');

        $this->assertEquals(
            7000.00,
            (float) $plan->fresh()->monthlyCategoryBudgets->sum('total_budget'),
        );
    }

    public function test_recurring_normal_income_updates_future_plans_and_defaults_new_plans(): void
    {
        Carbon::setTestNow('2026-10-24 12:00:00');
        try {
            $past = app(MonthlyPlanService::class)->create('2026-09-01', 4000, 100);
            $current = app(MonthlyPlanService::class)->create('2026-10-01', 4500, 200);
            $future = app(MonthlyPlanService::class)->create('2026-11-01', 5000, 300);

            $this->putJson('/api/recurring-income', [
                'normal_income' => 5200,
            ])->assertOk()
                ->assertJsonPath('data.normal_income', '5200.00');

            $this->assertEquals('4000.00', $past->fresh()->normal_income);
            $this->assertEquals('4500.00', $current->fresh()->normal_income);
            $this->assertEquals('5200.00', $future->fresh()->normal_income);
            $this->assertEquals('300.00', $future->fresh()->extra_income);

            $this->postJson('/api/monthly-plans', [
                'month' => '2026-12-01',
                'extra_income' => 0,
            ])->assertCreated()
                ->assertJsonPath('data.normal_income', '5200.00');
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_it_automatically_creates_a_monthly_plan_using_recurring_income(): void
    {
        $this->putJson('/api/recurring-income', [
            'normal_income' => 4800,
        ])->assertOk();

        $firstResponse = $this->postJson('/api/monthly-plans/ensure', [
            'month' => '2026-12-01',
        ])->assertOk()
            ->assertJsonPath('data.normal_income', '4800.00')
            ->assertJsonPath('data.extra_income', '0.00');

        $this->postJson('/api/monthly-plans/ensure', [
            'month' => '2026-12-01',
        ])->assertOk()
            ->assertJsonPath('data.id', $firstResponse->json('data.id'));

        $this->assertDatabaseCount('monthly_plans', 1);
    }

    public function test_it_rejects_expenses_for_categories_outside_the_plan(): void
    {
        app(MonthlyPlanService::class)->create('2026-11-01', 4500, 500);
        $inactiveCategory = Category::query()->create([
            'name' => 'Inativa',
            'normal_percentage' => 0,
            'extra_percentage' => 0,
            'active' => false,
        ]);

        $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $inactiveCategory->id,
            'description' => 'Teste',
            'amount' => 10,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('category_id');
    }

    public function test_it_generates_monthly_quarterly_and_limited_installment_expenses(): void
    {
        foreach (['2026-11-01', '2026-12-01', '2027-01-01', '2027-02-01', '2027-03-01'] as $month) {
            app(MonthlyPlanService::class)->create($month, 4500, 0);
        }
        $category = Category::query()->where('name', 'Despesas essenciais')->firstOrFail();

        $monthly = $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $category->id,
            'description' => 'Academia',
            'amount' => 80,
            'payment_method' => 'credit_card',
            'recurrence_type' => 'recurring',
            'repeat_every_months' => 1,
        ])->assertCreated()
            ->assertJsonPath('data.recurrence_type', 'recurring');

        $this->assertDatabaseHas('expenses', [
            'monthly_plan_id' => MonthlyPlan::query()->whereDate('month', '2026-12-01')->value('id'),
            'description' => 'Academia',
            'payment_method' => 'credit_card',
        ]);

        $quarterly = $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $category->id,
            'description' => 'Seguro trimestral',
            'amount' => 300,
            'recurrence_type' => 'recurring',
            'repeat_every_months' => 3,
        ])->assertCreated();
        $quarterlyId = $quarterly->json('data.id');
        $quarterlySeriesId = Expense::query()->findOrFail($quarterlyId)->recurring_expense_id;

        $this->assertDatabaseHas('expenses', [
            'monthly_plan_id' => MonthlyPlan::query()->whereDate('month', '2027-02-01')->value('id'),
            'recurring_expense_id' => $quarterlySeriesId,
        ]);
        $this->assertDatabaseMissing('expenses', [
            'monthly_plan_id' => MonthlyPlan::query()->whereDate('month', '2026-12-01')->value('id'),
            'recurring_expense_id' => $quarterlySeriesId,
        ]);

        $installments = $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $category->id,
            'description' => 'Notebook parcelado',
            'amount' => 250,
            'recurrence_type' => 'installment',
            'installments_total' => 3,
        ])->assertCreated()
            ->assertJsonPath('data.installment_number', 1)
            ->assertJsonPath('data.installments_total', 3);
        $installmentSeriesId = Expense::query()->findOrFail($installments->json('data.id'))->recurring_expense_id;

        $this->assertSame(3, Expense::query()->where('recurring_expense_id', $installmentSeriesId)->count());
        $this->assertDatabaseMissing('expenses', [
            'monthly_plan_id' => MonthlyPlan::query()->whereDate('month', '2027-02-01')->value('id'),
            'recurring_expense_id' => $installmentSeriesId,
        ]);
    }

    public function test_editing_a_recurring_expense_updates_the_selected_and_future_occurrences_only(): void
    {
        foreach (['2026-11-01', '2026-12-01', '2027-01-01'] as $month) {
            app(MonthlyPlanService::class)->create($month, 4500, 0);
        }
        $category = Category::query()->where('name', 'Despesas essenciais')->firstOrFail();
        $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $category->id,
            'description' => 'Internet',
            'amount' => 100,
            'recurrence_type' => 'recurring',
            'repeat_every_months' => 1,
        ])->assertCreated();
        $december = MonthlyPlan::query()
            ->whereDate('month', '2026-12-01')
            ->firstOrFail()
            ->expenses()
            ->where('description', 'Internet')
            ->firstOrFail();

        $this->patchJson("/api/expenses/{$december->id}", [
            'category_id' => $category->id,
            'description' => 'Internet atualizado',
            'amount' => 120,
            'payment_method' => 'credit_card',
            'recurrence_type' => 'recurring',
            'repeat_every_months' => 1,
        ])->assertOk()
            ->assertJsonPath('data.description', 'Internet atualizado')
            ->assertJsonPath('data.payment_method', 'credit_card');

        $this->assertDatabaseHas('expenses', [
            'monthly_plan_id' => MonthlyPlan::query()->whereDate('month', '2026-11-01')->value('id'),
            'description' => 'Internet',
            'amount' => '100.00',
        ]);
        $this->assertDatabaseHas('expenses', [
            'monthly_plan_id' => MonthlyPlan::query()->whereDate('month', '2027-01-01')->value('id'),
            'description' => 'Internet atualizado',
            'amount' => '120.00',
            'payment_method' => 'credit_card',
        ]);
    }

    public function test_editing_a_one_time_expense_to_recurrent_keeps_one_occurrence_in_the_month(): void
    {
        foreach (['2026-11-01', '2026-12-01'] as $month) {
            app(MonthlyPlanService::class)->create($month, 4500, 0);
        }
        $category = Category::query()->where('name', 'Despesas essenciais')->firstOrFail();
        $created = $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $category->id,
            'description' => 'Conta de água',
            'amount' => 50,
        ])->assertCreated();
        $expenseId = $created->json('data.id');

        $this->patchJson("/api/expenses/{$expenseId}", [
            'category_id' => $category->id,
            'description' => 'Conta de água',
            'amount' => 50,
            'recurrence_type' => 'recurring',
            'repeat_every_months' => 1,
        ])->assertOk();

        $this->assertSame(1, MonthlyPlan::query()
            ->whereDate('month', '2026-11-01')
            ->firstOrFail()
            ->expenses()
            ->where('description', 'Conta de água')
            ->count());
        $this->assertSame(1, MonthlyPlan::query()
            ->whereDate('month', '2026-12-01')
            ->firstOrFail()
            ->expenses()
            ->where('description', 'Conta de água')
            ->count());
    }

    public function test_deleting_a_recurring_expense_occurrence_does_not_regenerate_it(): void
    {
        $plan = app(MonthlyPlanService::class)->create('2026-11-01', 4500, 0);
        $category = Category::query()->where('name', 'Despesas essenciais')->firstOrFail();
        $created = $this->postJson('/api/expenses', [
            'month' => '2026-11-01',
            'category_id' => $category->id,
            'description' => 'Assinatura',
            'amount' => 25,
            'recurrence_type' => 'recurring',
            'repeat_every_months' => 1,
        ])->assertCreated();
        $expenseId = $created->json('data.id');

        $this->deleteJson("/api/expenses/{$expenseId}")->assertOk();
        $this->getJson('/api/expenses?month=2026-11-01')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->assertDatabaseHas('recurring_expense_exclusions', [
            'monthly_plan_id' => $plan->id,
        ]);
    }

    public function test_it_updates_category_distribution_only_when_totals_are_one_hundred(): void
    {
        $categories = Category::query()->where('active', true)->orderBy('id')->get();
        $payload = $categories->map(fn (Category $category) => [
            'id' => $category->id,
            'normal_percentage' => $category->name === 'Despesas essenciais' ? 50 : $category->normal_percentage,
            'extra_percentage' => $category->extra_percentage,
        ])->all();

        $this->putJson('/api/categories/distribution', ['categories' => $payload])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('categories');

        $payload[0]['normal_percentage'] = 45;

        $this->putJson('/api/categories/distribution', ['categories' => $payload])
            ->assertOk()
            ->assertJsonCount(3, 'data');
    }

    public function test_distribution_changes_refresh_current_and_future_plans_but_preserve_past_plans(): void
    {
        Carbon::setTestNow('2026-10-24 12:00:00');
        try {
            $pastPlan = app(MonthlyPlanService::class)->create('2026-09-01', 4500, 500);
            $currentPlan = app(MonthlyPlanService::class)->create('2026-10-01', 4500, 500);
            $futurePlan = app(MonthlyPlanService::class)->create('2026-11-01', 4500, 500);

            $categories = Category::query()->where('active', true)->orderBy('id')->get();
            $payload = $categories->map(fn (Category $category) => [
                'id' => $category->id,
                'normal_percentage' => match ($category->name) {
                    'Despesas essenciais' => 50,
                    'Estilo de vida' => 20,
                    default => 30,
                },
                'extra_percentage' => $category->extra_percentage,
            ])->all();

            $this->putJson('/api/categories/distribution', ['categories' => $payload])
                ->assertOk();

            $pastBudget = $pastPlan->fresh()->monthlyCategoryBudgets
                ->first(fn ($budget) => $budget->category->name === 'Despesas essenciais');
            $currentBudget = $currentPlan->fresh()->monthlyCategoryBudgets
                ->first(fn ($budget) => $budget->category->name === 'Despesas essenciais');
            $futureBudget = $futurePlan->fresh()->monthlyCategoryBudgets
                ->first(fn ($budget) => $budget->category->name === 'Despesas essenciais');

            $this->assertEquals('45.00', $pastBudget->normal_percentage);
            $this->assertEquals('50.00', $currentBudget->normal_percentage);
            $this->assertEquals('2250.00', $currentBudget->normal_amount);
            $this->assertEquals('50.00', $futureBudget->normal_percentage);
            $this->assertEquals(5000.00, (float) $currentPlan->fresh()->monthlyCategoryBudgets->sum('total_budget'));
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_it_tracks_fund_and_goal_balances_and_prevents_overspending(): void
    {
        $account = BalanceAccount::query()->firstOrFail();
        $goal = $this->postJson('/api/goals', [
            'name' => 'Viagem',
            'balance_account_id' => $account->id,
            'target_amount' => 1000,
        ])->assertCreated()
            ->assertJsonPath('data.current_amount', 0)
            ->json('data.id');

        $this->postJson("/api/funds/{$account->id}/movements", [
            'type' => 'deposit',
            'amount' => 250,
            'purchase_goal_id' => $goal,
        ])->assertCreated();

        $this->postJson("/api/funds/{$account->id}/movements", [
            'type' => 'withdrawal',
            'amount' => 300,
            'purchase_goal_id' => $goal,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('amount');

        $this->getJson('/api/funds')
            ->assertOk()
            ->assertJsonPath('data.0.goals.0.current_amount', 250)
            ->assertJsonPath('data.0.balance', 250);
    }

    public function test_it_cannot_complete_a_goal_before_reaching_its_target(): void
    {
        $account = BalanceAccount::query()->firstOrFail();
        $goal = PurchaseGoal::query()->create([
            'name' => 'Viagem',
            'balance_account_id' => $account->id,
            'target_amount' => 1000,
            'priority' => 1,
        ]);
        BalanceMovement::query()->create([
            'balance_account_id' => $account->id,
            'purchase_goal_id' => $goal->id,
            'type' => 'deposit',
            'amount' => 999.99,
        ]);

        $this->postJson("/api/goals/{$goal->id}/complete")
            ->assertUnprocessable()
            ->assertJsonValidationErrors('goal');

        $this->assertDatabaseHas('purchase_goals', ['id' => $goal->id]);
        $this->assertDatabaseCount('balance_movements', 1);
        $this->assertDatabaseHas('balance_accounts', [
            'id' => $account->id,
            'initial_balance' => 0,
        ]);
    }

    public function test_it_completes_a_goal_from_the_fund_balance_and_deducts_its_target_amount(): void
    {
        Storage::fake('public');
        $account = BalanceAccount::query()->firstOrFail();
        $goal = PurchaseGoal::query()->create([
            'name' => 'Viagem',
            'balance_account_id' => $account->id,
            'target_amount' => 1000,
            'priority' => 1,
            'image_url' => 'goals/viagem.png',
        ]);
        $nextGoal = PurchaseGoal::query()->create([
            'name' => 'Notebook',
            'balance_account_id' => $account->id,
            'target_amount' => 2000,
            'priority' => 2,
        ]);
        Storage::disk('public')->put('goals/viagem.png', 'image');
        $deposit = BalanceMovement::query()->create([
            'balance_account_id' => $account->id,
            'purchase_goal_id' => $goal->id,
            'type' => 'deposit',
            'amount' => 800,
        ]);
        BalanceMovement::query()->create([
            'balance_account_id' => $account->id,
            'type' => 'deposit',
            'amount' => 300,
        ]);

        $this->getJson('/api/funds')
            ->assertOk()
            ->assertJsonPath('data.0.balance', 1100)
            ->assertJsonPath('data.0.goals.0.current_amount', 800);

        $this->postJson("/api/goals/{$goal->id}/complete")
            ->assertOk()
            ->assertJsonPath('data', null);

        $this->assertDatabaseMissing('purchase_goals', ['id' => $goal->id]);
        $this->assertDatabaseHas('purchase_goals', [
            'id' => $nextGoal->id,
            'priority' => 1,
        ]);
        $this->assertDatabaseHas('balance_movements', [
            'id' => $deposit->id,
            'purchase_goal_id' => null,
            'type' => 'deposit',
            'amount' => 800,
        ]);
        $this->assertDatabaseHas('balance_movements', [
            'balance_account_id' => $account->id,
            'purchase_goal_id' => null,
            'type' => 'withdrawal',
            'amount' => 1000,
            'description' => 'Conclusão da meta: Viagem',
        ]);
        Storage::disk('public')->assertMissing('goals/viagem.png');

        $this->getJson('/api/funds')
            ->assertOk()
            ->assertJsonPath('data.0.balance', 100)
            ->assertJsonCount(1, 'data.0.goals');
    }

    public function test_it_orders_goals_within_a_fund_and_uploads_goal_images(): void
    {
        Storage::fake('public');
        $account = BalanceAccount::query()->firstOrFail();

        $firstGoalId = $this->postJson('/api/goals', [
            'name' => 'Reserva',
            'balance_account_id' => $account->id,
            'target_amount' => 1000,
        ])->assertCreated()
            ->assertJsonPath('data.priority', 1)
            ->json('data.id');

        $secondGoal = $this->post('/api/goals', [
            'name' => 'Viagem',
            'balance_account_id' => $account->id,
            'target_amount' => 2500,
            'priority' => 1,
            'image' => UploadedFile::fake()->createWithContent(
                'viagem.png',
                base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p6kAAAAASUVORK5CYII=')
            ),
        ])->assertCreated();

        $secondGoalId = $secondGoal->json('data.id');
        $imagePath = PurchaseGoal::query()->findOrFail($secondGoalId)->image_url;

        $secondGoal->assertJsonPath('data.priority', 1)
            ->assertJsonPath('data.image_url', "/api/goals/{$secondGoalId}/image");
        Storage::disk('public')->assertExists($imagePath);
        $this->get("/api/goals/{$secondGoalId}/image")->assertOk();

        $this->assertDatabaseHas('purchase_goals', [
            'id' => $firstGoalId,
            'priority' => 2,
        ]);

        $this->patchJson("/api/goals/{$secondGoalId}", [
            'name' => 'Viagem dos sonhos',
            'target_amount' => 3000,
            'priority' => 2,
        ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Viagem dos sonhos')
            ->assertJsonPath('data.target_amount', '3000.00')
            ->assertJsonPath('data.priority', 2);

        $this->assertDatabaseHas('purchase_goals', [
            'id' => $firstGoalId,
            'priority' => 1,
        ]);
    }

    public function test_it_deletes_a_goal_and_preserves_movements_and_remaining_priorities(): void
    {
        Storage::fake('public');
        $account = BalanceAccount::query()->firstOrFail();
        $firstGoal = PurchaseGoal::query()->create([
            'name' => 'Primeira meta',
            'balance_account_id' => $account->id,
            'target_amount' => 1000,
            'priority' => 1,
            'image_url' => 'goals/primeira.png',
        ]);
        $secondGoal = PurchaseGoal::query()->create([
            'name' => 'Segunda meta',
            'balance_account_id' => $account->id,
            'target_amount' => 2000,
            'priority' => 2,
        ]);
        Storage::disk('public')->put('goals/primeira.png', 'image');
        $movement = BalanceMovement::query()->create([
            'balance_account_id' => $account->id,
            'purchase_goal_id' => $firstGoal->id,
            'type' => 'deposit',
            'amount' => 100,
        ]);

        $this->deleteJson("/api/goals/{$firstGoal->id}")
            ->assertOk()
            ->assertJsonPath('data', null);

        $this->assertDatabaseMissing('purchase_goals', ['id' => $firstGoal->id]);
        $this->assertDatabaseHas('purchase_goals', [
            'id' => $secondGoal->id,
            'priority' => 1,
        ]);
        $this->assertDatabaseHas('balance_movements', [
            'id' => $movement->id,
            'purchase_goal_id' => null,
            'amount' => 100,
        ]);
        Storage::disk('public')->assertMissing('goals/primeira.png');
    }

    public function test_it_clears_existing_goals_without_deleting_the_movement_history(): void
    {
        Storage::fake('public');
        $account = BalanceAccount::query()->firstOrFail();
        $goal = PurchaseGoal::query()->create([
            'name' => 'Viagem',
            'balance_account_id' => $account->id,
            'target_amount' => 2500,
            'priority' => 1,
            'image_url' => 'goals/viagem.png',
        ]);
        Storage::disk('public')->put('goals/viagem.png', 'image');
        $movement = BalanceMovement::query()->create([
            'balance_account_id' => $account->id,
            'purchase_goal_id' => $goal->id,
            'type' => 'deposit',
            'amount' => 100,
        ]);

        $this->artisan('goals:clear-existing')
            ->expectsConfirmation('Confirma a remoção de todas as metas existentes?', 'yes')
            ->expectsOutput('Metas removidas. O histórico de movimentações foi preservado.')
            ->assertExitCode(0);

        $this->assertDatabaseMissing('purchase_goals', ['id' => $goal->id]);
        $this->assertDatabaseHas('balance_movements', [
            'id' => $movement->id,
            'purchase_goal_id' => null,
            'amount' => 100,
        ]);
        Storage::disk('public')->assertMissing('goals/viagem.png');
    }
}
