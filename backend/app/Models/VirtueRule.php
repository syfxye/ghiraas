<?php

namespace App\Models;

use App\Models\Concerns\HasReviewStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VirtueRule extends Model
{
    use HasReviewStatus;

    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id', 'item_id', 'rule_type', 'group_size', 'group_scope', 'threshold', 'reward_type', 'reward_quantity',
        'reward_unit', 'hadith_id', 'symbol', 'conditions', 'calc_note', 'status', 'verification_date',
    ];

    protected function casts(): array
    {
        return ['verification_date' => 'date:Y-m-d'];
    }

    public function hadith(): BelongsTo
    {
        return $this->belongsTo(Hadith::class);
    }

    public function toClient(): array
    {
        return [
            'id' => $this->id, 'itemId' => $this->item_id, 'ruleType' => $this->rule_type, 'groupSize' => $this->group_size,
            'groupScope' => $this->group_scope, 'threshold' => $this->threshold, 'rewardType' => $this->reward_type,
            'rewardQuantity' => $this->reward_quantity, 'rewardUnit' => $this->reward_unit, 'hadithId' => $this->hadith_id,
            'symbol' => $this->symbol, 'conditions' => $this->conditions, 'calcNote' => $this->calc_note, 'status' => $this->status,
            'verificationDate' => $this->verification_date?->format('Y-m-d'),
        ];
    }
}
